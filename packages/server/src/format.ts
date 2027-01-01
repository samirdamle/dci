import type {
  DciAncestor,
  DciContextNode,
  DciInkMark,
  DciNarration,
} from '@samirdamle/dci-protocol';

export type ContextStyle = 'xml' | 'json' | 'markdown';

export interface FormatOptions {
  /** Default `'xml'`: tagged sections, which work well with Claude. */
  style?: ContextStyle;
}

const escapeText = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s: string) => escapeText(s).replace(/"/g, '&quot;');

const ancestorName = (a: DciAncestor) =>
  a.private ? '(private)' : (a.label ?? a.id ?? a.type ?? '(unnamed)');

/** Human-readable name of a node: label, id, fallback tag, or type. */
function nodeName(node: DciContextNode): string {
  return (
    node.label ?? node.id ?? (node.fallback ? `<${node.fallback.tagName}>` : node.type) ?? 'node'
  );
}

function path(node: DciContextNode): string {
  return [...(node.ancestors ?? []).map(ancestorName), nodeName(node)].join(' › ');
}

const hasData = (data: Record<string, unknown>) => Object.keys(data).length > 0;

/** Tells the model what markers are, when the selection has them. */
const MARKER_NOTE =
  'Each item has a marker (such as A or 1) shown on the page; the user may refer to an item by its marker, as in "compare A and B".';
const hasMarkers = (context: DciContextNode[]) => context.some((n) => n.marker);

function xml(context: DciContextNode[]): string {
  const nodes = context.map((node, i) => {
    const attrs = [
      `index="${i + 1}"`,
      node.marker && `marker="${escapeAttr(node.marker)}"`,
      node.type && `type="${escapeAttr(node.type)}"`,
      node.id && `id="${escapeAttr(node.id)}"`,
      `source="${node.source}"`,
    ].filter(Boolean);
    const children: string[] = [];
    if (node.label) children.push(`<label>${escapeText(node.label)}</label>`);
    if (node.ancestors?.length) children.push(`<path>${escapeText(path(node))}</path>`);
    if (hasData(node.data)) children.push(`<data>${escapeText(JSON.stringify(node.data))}</data>`);
    if (node.fallback)
      children.push(`<element>${escapeText(JSON.stringify(node.fallback))}</element>`);
    if (node.text) {
      const note = node.text.truncated
        ? ` (excerpt truncated to ${node.text.excerpt.length} characters)`
        : '';
      children.push(`<text>${escapeText(node.text.excerpt)}${note}</text>`);
    }
    const open = `  <node ${attrs.join(' ')}`;
    return children.length
      ? [`${open}>`, ...children.map((c) => `    ${c}`), '  </node>'].join('\n')
      : `${open} />`;
  });
  const note = hasMarkers(context) ? [`  <note>${escapeText(MARKER_NOTE)}</note>`] : [];
  return ['<selected_context>', ...note, ...nodes, '</selected_context>'].join('\n');
}

function markdown(context: DciContextNode[]): string {
  const items = context.map((node, i) => {
    // A text item renders as a quoted block (spec §8.2): the marker, the
    // short excerpt as its label, the ancestor path, then the excerpt itself.
    // The serialized range endpoints are transport detail and never appear.
    if (node.source === 'text' && node.text) {
      const marker = node.marker ? ` ${node.marker}` : '';
      const ancestorPath = (node.ancestors ?? []).map(ancestorName).join(' › ');
      const label = node.label ?? node.text.excerpt;
      const heading = `${i + 1}. Selected text${marker} ("${label}"${ancestorPath ? ` in ${ancestorPath}` : ''}):`;
      const lines = [heading, `   > ${node.text.excerpt}`];
      if (node.text.truncated)
        lines.push(`   (excerpt truncated to ${node.text.excerpt.length} characters)`);
      return lines.join('\n');
    }
    const meta = [node.type, node.id && `id \`${node.id}\``].filter(Boolean).join(', ');
    const marker = node.marker ? `[${node.marker}] ` : '';
    const lines = [`${i + 1}. ${marker}**${nodeName(node)}**${meta ? ` (${meta})` : ''}`];
    if (node.ancestors?.length) lines.push(`   - Path: ${path(node)}`);
    if (hasData(node.data)) lines.push(`   - Data: \`${JSON.stringify(node.data)}\``);
    if (node.fallback) lines.push(`   - Element: \`${JSON.stringify(node.fallback)}\``);
    return lines.join('\n');
  });
  const note = hasMarkers(context) ? [MARKER_NOTE, ''] : [];
  return ['## Selected context', '', ...note, ...items].join('\n');
}

/**
 * Turn selected context into a block for an LLM prompt, using labels, types,
 * ancestor paths and data. Put it next to the user's question.
 */
export function formatContextForPrompt(
  context: DciContextNode[],
  { style = 'xml' }: FormatOptions = {},
): string {
  if (style === 'json') return JSON.stringify(context, null, 2);
  if (style === 'markdown') return markdown(context);
  return xml(context);
}

/** Render words with inline `[refs=...]` tags only when the active ref set changes. */
function inlineTranscript(narration: DciNarration, formatRef: (refs: string[]) => string): string {
  let prev = '';
  return narration.words
    .map((w) => {
      const key = w.refs?.length ? w.refs.join(',') : '';
      const prefix = key && key !== prev ? `${formatRef(w.refs!)} ` : '';
      prev = key;
      return `${prefix}${w.text}`;
    })
    .join(' ');
}

function markSummary(m: DciInkMark): string {
  if (m.kind === 'arrow') return `${m.fromRef ?? '?'} → ${m.toRef ?? '?'}`;
  return m.refs?.length ? m.refs.join(', ') : '(unannotated)';
}

function narrationXml(narration: DciNarration, context: DciContextNode[]): string {
  const lines = [
    `<narration version="${narration.version}" duration_ms="${narration.durationMs}" language="${escapeAttr(narration.language)}" provider="${escapeAttr(narration.sttProvider)}">`,
  ];
  if (narration.nodes.length) {
    lines.push('  <nodes>');
    for (const ref of narration.nodes) {
      const node = context[ref.contextIndex];
      const attrs = [
        `ref="${escapeAttr(ref.ref)}"`,
        node?.type && `type="${escapeAttr(node.type)}"`,
        node?.id && `id="${escapeAttr(node.id)}"`,
      ].filter(Boolean);
      lines.push(
        node
          ? `    <node ${attrs.join(' ')}>${escapeText(nodeName(node))}</node>`
          : `    <node ${attrs.join(' ')} />`,
      );
    }
    lines.push('  </nodes>');
  }
  if (narration.words.length) {
    const wordsEscaped = narration.words.map((w) => ({ ...w, text: escapeText(w.text) }));
    const inline = inlineTranscript(
      { ...narration, words: wordsEscaped },
      (refs) => `[refs=${refs.map(escapeText).join(',')}]`,
    );
    lines.push(`  <transcript>${inline}</transcript>`);
  }
  if (narration.pointer.length) {
    lines.push('  <pointer_events>');
    for (const ev of narration.pointer) {
      const end = ev.endMs !== undefined ? ` end_ms="${ev.endMs}"` : '';
      lines.push(
        `    <event kind="${ev.kind}" time_ms="${ev.timeMs}"${end} ref="${escapeAttr(ev.ref)}" />`,
      );
    }
    lines.push('  </pointer_events>');
  }
  if (narration.marks.length) {
    lines.push('  <ink_marks>');
    for (const m of narration.marks) {
      const target =
        m.kind === 'arrow'
          ? `${m.fromRef ? ` from="${escapeAttr(m.fromRef)}"` : ''}${m.toRef ? ` to="${escapeAttr(m.toRef)}"` : ''}`
          : m.refs?.length
            ? ` refs="${escapeAttr(m.refs.join(','))}"`
            : '';
      lines.push(
        `    <mark id="${escapeAttr(m.id)}" kind="${m.kind}" start_ms="${m.startMs}" end_ms="${m.endMs}"${target} />`,
      );
    }
    lines.push('  </ink_marks>');
  }
  if (narration.snapshots?.length) {
    lines.push('  <snapshots>');
    for (const s of narration.snapshots) {
      lines.push(
        `    <snapshot id="${escapeAttr(s.id)}" time_ms="${s.timeMs}" mime_type="${s.mimeType}" source="${s.source}" width="${s.width}" height="${s.height}" redacted_count="${s.redactedCount}" />`,
      );
    }
    lines.push('  </snapshots>');
  }
  lines.push('</narration>');
  return lines.join('\n');
}

function narrationMarkdown(narration: DciNarration, context: DciContextNode[]): string {
  const lines = [
    `## Narration (${narration.durationMs}ms, ${narration.language}, ${narration.sttProvider})`,
  ];
  if (narration.nodes.length) {
    lines.push('', '### Referenced nodes');
    for (const ref of narration.nodes) {
      const node = context[ref.contextIndex];
      const meta = node
        ? [node.type, node.id && `id \`${node.id}\``].filter(Boolean).join(', ')
        : '';
      const name = node ? nodeName(node) : '(missing)';
      lines.push(`- **${ref.ref}**: ${name}${meta ? ` (${meta})` : ''}`);
    }
  }
  if (narration.words.length) {
    lines.push(
      '',
      '### Transcript',
      inlineTranscript(narration, (refs) => `[${refs.join(',')}]`),
    );
  }
  if (narration.marks.length) {
    lines.push('', '### Ink marks');
    for (const m of narration.marks) {
      lines.push(`- ${m.kind} (\`${m.id}\`, ${m.startMs}–${m.endMs}ms): ${markSummary(m)}`);
    }
  }
  if (narration.snapshots?.length) {
    lines.push('', '### Snapshots');
    for (const s of narration.snapshots) {
      lines.push(
        `- Snapshot \`${s.id}\` (${s.source}, ${s.width}×${s.height}, ${s.mimeType}, ${s.redactedCount} redacted)`,
      );
    }
  }
  return lines.join('\n');
}

/**
 * Format a multimodal narration timeline for an LLM prompt. Raw snapshot base64
 * bytes are omitted so text prompts stay small; pass images separately to vision APIs.
 */
export function formatNarrationForPrompt(
  narration: DciNarration,
  context: DciContextNode[],
  { style = 'xml' }: FormatOptions = {},
): string {
  if (style === 'json') {
    const { snapshots, ...rest } = narration;
    const redacted = snapshots
      ? {
          snapshots: snapshots.map(({ data: _omit, ...meta }) => ({
            ...meta,
            dataOmitted: true as const,
          })),
        }
      : {};
    return JSON.stringify({ ...rest, ...redacted }, null, 2);
  }
  if (style === 'markdown') return narrationMarkdown(narration, context);
  return narrationXml(narration, context);
}
