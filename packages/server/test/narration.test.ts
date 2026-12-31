import type { DciContextNode, DciNarration } from '@samirdamle/dci-protocol';
import { describe, expect, it } from 'vitest';
import { formatNarrationForPrompt } from '../src/index';

const context: DciContextNode[] = [
  {
    id: 'deal_1',
    type: 'deal',
    label: 'Acme <Q4> & Co',
    marker: 'A',
    data: {},
    source: 'annotated',
  },
  { id: 'col_won', type: 'stage', label: 'Closed Won', data: {}, source: 'annotated' },
];

const narration: DciNarration = {
  version: 1,
  durationMs: 2400,
  language: 'en',
  sttProvider: 'tinyasr-wasm',
  alignWindowMs: [800, 300],
  nodes: [
    { ref: 'A', contextIndex: 0 },
    { ref: 'n1', contextIndex: 1 },
  ],
  words: [
    { text: 'Move', startMs: 100, endMs: 300 },
    { text: '<this>', startMs: 320, endMs: 520, refs: ['A'], markIds: ['m1'] },
    { text: 'deal', startMs: 530, endMs: 700, refs: ['A'], markIds: ['m1'] },
    { text: 'here', startMs: 900, endMs: 1150, refs: ['n1'], markIds: ['m1'] },
  ],
  pointer: [
    { kind: 'dwell', timeMs: 120, endMs: 650, ref: 'A' },
    { kind: 'select', timeMs: 300, ref: 'A' },
  ],
  marks: [
    {
      id: 'm1',
      kind: 'arrow',
      startMs: 300,
      endMs: 1100,
      points: [
        [0.1, 0.2],
        [0.8, 0.2],
      ],
      bbox: [0.1, 0.2, 0.7, 0],
      fromRef: 'A',
      toRef: 'n1',
    },
    {
      id: 'm2',
      kind: 'circle',
      startMs: 1300,
      endMs: 1900,
      points: [
        [0.2, 0.2],
        [0.3, 0.3],
      ],
      bbox: [0.2, 0.2, 0.1, 0.1],
      refs: ['A'],
    },
  ],
  snapshots: [
    {
      id: 'snap1',
      timeMs: 1100,
      mimeType: 'image/png',
      data: 'SECRET_BASE64_IMAGE_BYTES',
      width: 1280,
      height: 720,
      source: 'dom',
      redactedCount: 1,
    },
  ],
};

describe('formatNarrationForPrompt', () => {
  it('formats XML by default, escaping untrusted text and omitting raw snapshot base64', () => {
    const out = formatNarrationForPrompt(narration, context);
    expect(out).toContain(
      '<narration version="1" duration_ms="2400" language="en" provider="tinyasr-wasm">',
    );
    expect(out).toContain('ref="A"');
    expect(out).toContain('Acme &lt;Q4&gt; &amp; Co');
    expect(out).toContain('Move [refs=A] &lt;this&gt; deal [refs=n1] here');
    expect(out).toContain('kind="arrow"');
    expect(out).toContain('from="A" to="n1"');
    expect(out).toContain('kind="circle"');
    expect(out).toContain('refs="A"');
    expect(out).toContain('redacted_count="1"');
    expect(out).not.toContain('SECRET_BASE64_IMAGE_BYTES');
  });

  it('formats markdown cleanly without raw snapshot base64', () => {
    const out = formatNarrationForPrompt(narration, context, { style: 'markdown' });
    expect(out).toContain('## Narration (2400ms, en, tinyasr-wasm)');
    expect(out).toContain('- **A**: Acme <Q4> & Co (deal, id `deal_1`)');
    expect(out).toContain('Move [A] <this> deal [n1] here');
    expect(out).toContain('arrow (`m1`, 300–1100ms): A → n1');
    expect(out).toContain('circle (`m2`, 1300–1900ms): A');
    expect(out).toContain('Snapshot `snap1`');
    expect(out).not.toContain('SECRET_BASE64_IMAGE_BYTES');
  });

  it('formats JSON with snapshot base64 omitted and byte metadata preserved', () => {
    const parsed = JSON.parse(formatNarrationForPrompt(narration, context, { style: 'json' }));
    expect(parsed.durationMs).toBe(2400);
    expect(parsed.snapshots).toEqual([
      {
        id: 'snap1',
        timeMs: 1100,
        mimeType: 'image/png',
        width: 1280,
        height: 720,
        source: 'dom',
        redactedCount: 1,
        dataOmitted: true,
      },
    ]);
    expect(JSON.stringify(parsed)).not.toContain('SECRET_BASE64_IMAGE_BYTES');
  });

  it('handles empty narration arrays gracefully', () => {
    const empty: DciNarration = {
      version: 1,
      durationMs: 0,
      language: 'en',
      sttProvider: 'fake',
      alignWindowMs: [800, 300],
      nodes: [],
      words: [],
      pointer: [],
      marks: [],
    };
    const xml = formatNarrationForPrompt(empty, []);
    expect(xml).toContain('<narration version="1" duration_ms="0" language="en" provider="fake"');
    expect(xml).not.toContain('<snapshots>');
    const md = formatNarrationForPrompt(empty, [], { style: 'markdown' });
    expect(md).toContain('## Narration (0ms, en, fake)');
  });
});
