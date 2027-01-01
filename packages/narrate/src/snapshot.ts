import { DEFAULT_ATTRIBUTE, readDci, type Rect } from '@samirdamle/dci-core';
import type { DciInkMark, DciKeyframeSnapshot } from '@samirdamle/dci-protocol';

export type SnapshotMode = 'auto' | 'always' | 'never';

export interface DomCaptureResult {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  data: string;
}

export interface CaptureDomOptions {
  redactRects: Rect[];
  width: number;
  height: number;
}

export type CaptureDomFn = (options: CaptureDomOptions) => Promise<DomCaptureResult>;

export interface WireframeNode {
  ref: string;
  label?: string;
  rect?: [number, number, number, number];
}

export interface CollectRedactOptions {
  attribute?: string;
  redactSelectors?: string[];
}

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function toRect(el: Element): Rect | null {
  if (typeof el.getBoundingClientRect !== 'function') return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
}

/** Collect viewport bounding rects for private nodes, password inputs, and custom selectors. */
export function collectRedactRects(root: Element, options: CollectRedactOptions = {}): Rect[] {
  const attribute = options.attribute ?? DEFAULT_ATTRIBUTE;
  const rects: Rect[] = [];
  const seen = new Set<Element>();

  const add = (el: Element) => {
    if (seen.has(el)) return;
    seen.add(el);
    const r = toRect(el);
    if (r) rects.push(r);
  };

  for (const el of root.querySelectorAll(`[${attribute}]`)) {
    const parsed = readDci(el, { attribute });
    if (parsed?.private) add(el);
  }
  for (const el of root.querySelectorAll('input[type="password"]')) add(el);
  for (const sel of options.redactSelectors ?? []) {
    for (const el of root.querySelectorAll(sel)) add(el);
  }
  return rects;
}

function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin);
}

export interface WireframeInput {
  id: string;
  timeMs: number;
  width: number;
  height: number;
  nodes: WireframeNode[];
  marks: DciInkMark[];
  redactRects: Rect[];
}

/** Build a schematic SVG snapshot containing only non-private node boxes, labels, ink, and masks. */
export function buildWireframeSvg(input: WireframeInput): DciKeyframeSnapshot {
  const { width, height } = input;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
    `<rect x="0" y="0" width="${width}" height="${height}" fill="#f8fafc" />`,
  ];

  for (const node of input.nodes) {
    if (!node.rect) continue;
    const [x, y, w, h] = node.rect;
    parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#fff" stroke="#64748b" stroke-width="1.5" />`,
    );
    const text = node.label ? `${node.ref}: ${node.label}` : node.ref;
    parts.push(
      `<text x="${x + 6}" y="${y + 16}" font-family="sans-serif" font-size="12" fill="#0f172a">${escapeXml(text)}</text>`,
    );
  }

  for (const r of input.redactRects) {
    const w = Math.max(0, r.right - r.left);
    const h = Math.max(0, r.bottom - r.top);
    parts.push(`<rect x="${r.left}" y="${r.top}" width="${w}" height="${h}" fill="#111" />`);
  }

  for (const m of input.marks) {
    const pts = m.points
      .map(([x, y]) => `${Math.round(x * width)},${Math.round(y * height)}`)
      .join(' ');
    parts.push(
      `<polyline points="${pts}" fill="none" stroke="#ef4444" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />`,
    );
  }

  parts.push('</svg>');
  return {
    id: input.id,
    timeMs: input.timeMs,
    mimeType: 'image/svg+xml',
    data: encodeBase64(parts.join('')),
    width,
    height,
    source: 'wireframe',
    redactedCount: input.redactRects.length,
  };
}

export interface CaptureSnapshotOptions {
  root?: Element;
  attribute?: string;
  redactSelectors?: string[];
  mode?: SnapshotMode;
  timeMs: number;
  viewport: { width: number; height: number };
  nodes: WireframeNode[];
  marks: DciInkMark[];
  captureDom?: CaptureDomFn;
  maxBytes?: number;
  id?: string;
}

/**
 * Capture an optional redacted keyframe snapshot. Uses the pluggable `captureDom`
 * hook when provided and falls back to a schematic wireframe SVG if absent or failing.
 * Never calls `getDisplayMedia()`.
 */
export async function captureKeyframeSnapshot(
  options: CaptureSnapshotOptions,
): Promise<DciKeyframeSnapshot | null> {
  const mode = options.mode ?? 'auto';
  if (mode === 'never') return null;
  if (mode === 'auto' && options.marks.length === 0) return null;

  const root = options.root ?? document.body;
  const redactRects = collectRedactRects(root, {
    ...(options.attribute ? { attribute: options.attribute } : {}),
    ...(options.redactSelectors ? { redactSelectors: options.redactSelectors } : {}),
  });
  const id = options.id ?? `snap_${Math.round(options.timeMs)}`;
  const { width, height } = options.viewport;
  const maxBytes = options.maxBytes ?? 1_500_000;

  if (options.captureDom) {
    try {
      const dom = await options.captureDom({ redactRects, width, height });
      if (dom.data.length <= maxBytes) {
        return {
          id,
          timeMs: options.timeMs,
          mimeType: dom.mimeType,
          data: dom.data,
          width,
          height,
          source: 'dom',
          redactedCount: redactRects.length,
        };
      }
    } catch {
      // Fall back to schematic wireframe (e.g. tainted canvas / CORS error).
    }
  }

  return buildWireframeSvg({
    id,
    timeMs: options.timeMs,
    width,
    height,
    nodes: options.nodes,
    marks: options.marks,
    redactRects,
  });
}
