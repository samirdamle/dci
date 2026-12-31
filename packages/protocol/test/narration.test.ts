import { describe, expect, it } from 'vitest';
import { validateRequest, type DciNarration } from '../src/index';

const baseRequest = {
  v: 1,
  sessionId: 's1',
  prompt: 'Move this deal here',
  context: [
    {
      id: 'deal_1',
      type: 'deal',
      label: 'Acme Renewal',
      marker: 'A',
      data: {},
      source: 'annotated',
    },
    { id: 'col_won', type: 'stage', label: 'Closed Won', data: {}, source: 'annotated' },
  ],
  page: { url: 'https://x.test/', title: 'CRM' },
};

const validNarration: DciNarration = {
  version: 1,
  durationMs: 4200,
  language: 'en',
  sttProvider: 'tinyasr-wasm',
  alignWindowMs: [800, 300],
  nodes: [
    { ref: 'A', contextIndex: 0, rect: [10, 20, 120, 40] },
    { ref: 'n1', contextIndex: 1 },
  ],
  words: [
    { text: 'Move', startMs: 100, endMs: 320 },
    { text: 'this', startMs: 330, endMs: 560, confidence: 0.94, refs: ['A'], markIds: ['m1'] },
    { text: 'here', startMs: 900, endMs: 1180, refs: ['n1'], markIds: ['m1'] },
  ],
  pointer: [
    { kind: 'dwell', timeMs: 150, endMs: 700, ref: 'A' },
    { kind: 'select', timeMs: 250, ref: 'A' },
    { kind: 'deselect', timeMs: 2500, ref: 'A' },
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
      startMs: 1400,
      endMs: 2000,
      points: [
        [0.2, 0.3],
        [0.3, 0.4],
      ],
      bbox: [0.2, 0.3, 0.1, 0.1],
      refs: ['A'],
    },
  ],
  snapshots: [
    {
      id: 'snap1',
      timeMs: 1100,
      mimeType: 'image/svg+xml',
      data: 'PHN2Zz48L3N2Zz4=',
      width: 1280,
      height: 720,
      source: 'wireframe',
      redactedCount: 2,
    },
  ],
};

describe('validateRequest with narration', () => {
  it('accepts a request with a valid narration payload', () => {
    const req = { ...baseRequest, narration: validNarration };
    expect(validateRequest(req)).toEqual({ ok: true, value: req });
  });

  it('accepts a minimal narration without optional snapshots or optional fields', () => {
    const minimal: DciNarration = {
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
    expect(validateRequest({ ...baseRequest, narration: minimal }).ok).toBe(true);
  });

  it('rejects a non-object narration value', () => {
    const res = validateRequest({ ...baseRequest, narration: 'bad' });
    expect(res).toEqual({ ok: false, issues: ['narration must be an object'] });
  });

  it('reports issues for invalid top-level narration fields', () => {
    const res = validateRequest({
      ...baseRequest,
      narration: {
        version: 2,
        durationMs: -5,
        language: '',
        sttProvider: 123,
        alignWindowMs: [800],
        nodes: 'nope',
        words: {},
        pointer: null,
        marks: 1,
        snapshots: 'bad',
      },
    });
    expect(res.ok).toBe(false);
    expect(!res.ok && res.issues).toEqual([
      'narration.version must be 1',
      'narration.durationMs must be a finite number ≥ 0',
      'narration.language must be a non-empty string',
      'narration.sttProvider must be a non-empty string',
      'narration.alignWindowMs must be [number, number] ≥ 0',
      'narration.nodes must be an array',
      'narration.words must be an array',
      'narration.pointer must be an array',
      'narration.marks must be an array',
      'narration.snapshots must be an array',
    ]);
  });

  it('rejects out-of-range contextIndex and malformed node rect', () => {
    const res = validateRequest({
      ...baseRequest,
      narration: {
        ...validNarration,
        nodes: [
          null,
          { ref: '', contextIndex: 2, rect: [1, 2, 3] },
          { ref: 'B', contextIndex: -1 },
        ],
      },
    });
    expect(res.ok).toBe(false);
    expect(!res.ok && res.issues).toEqual([
      'narration.nodes[0] must be an object',
      'narration.nodes[1].ref must be a non-empty string',
      'narration.nodes[1].contextIndex must be an integer within context bounds',
      'narration.nodes[1].rect must be 4 finite numbers',
      'narration.nodes[2].contextIndex must be an integer within context bounds',
    ]);
  });

  it('rejects malformed words, pointer events, ink marks, and snapshots', () => {
    const res = validateRequest({
      ...baseRequest,
      narration: {
        ...validNarration,
        words: [
          null,
          { text: 1, startMs: 500, endMs: 200, confidence: 1.5, refs: 'A', markIds: [1] },
        ],
        pointer: [null, { kind: 'hover', timeMs: -1, endMs: -2, ref: '' }],
        marks: [
          null,
          {
            id: '',
            kind: 'triangle',
            startMs: 100,
            endMs: 50,
            points: [[0.1]],
            bbox: [0, 0, 1],
            refs: [42],
            fromRef: 1,
            toRef: 2,
          },
        ],
        snapshots: [
          null,
          {
            id: '',
            timeMs: -1,
            mimeType: 'image/gif',
            data: '',
            width: 0,
            height: -10,
            source: 'screen',
            redactedCount: 1.5,
          },
        ],
      },
    });
    expect(res.ok).toBe(false);
    expect(!res.ok && res.issues).toEqual([
      'narration.words[0] must be an object',
      'narration.words[1].text must be a string',
      'narration.words[1].endMs must be a finite number ≥ startMs',
      'narration.words[1].confidence must be a number in [0, 1]',
      'narration.words[1].refs must be an array of strings',
      'narration.words[1].markIds must be an array of strings',
      'narration.pointer[0] must be an object',
      "narration.pointer[1].kind must be 'dwell', 'select' or 'deselect'",
      'narration.pointer[1].timeMs must be a finite number ≥ 0',
      'narration.pointer[1].endMs must be a finite number ≥ timeMs',
      'narration.pointer[1].ref must be a non-empty string',
      'narration.marks[0] must be an object',
      'narration.marks[1].id must be a non-empty string',
      'narration.marks[1].kind is invalid',
      'narration.marks[1].endMs must be a finite number ≥ startMs',
      'narration.marks[1].points must be an array of [number, number]',
      'narration.marks[1].bbox must be 4 finite numbers',
      'narration.marks[1].refs must be an array of strings',
      'narration.marks[1].fromRef must be a string',
      'narration.marks[1].toRef must be a string',
      'narration.snapshots[0] must be an object',
      'narration.snapshots[1].id must be a non-empty string',
      'narration.snapshots[1].timeMs must be a finite number ≥ 0',
      'narration.snapshots[1].mimeType is invalid',
      'narration.snapshots[1].data must be a non-empty string',
      'narration.snapshots[1].width must be a finite number > 0',
      'narration.snapshots[1].height must be a finite number > 0',
      "narration.snapshots[1].source must be 'dom' or 'wireframe'",
      'narration.snapshots[1].redactedCount must be an integer ≥ 0',
    ]);
  });
});
