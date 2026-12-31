import type { DciInkMark, DciNarrationPointerEvent } from '@samirdamle/dci-protocol';
import { describe, expect, it } from 'vitest';
import { alignTimeline } from '../src/index';

describe('alignTimeline', () => {
  it('binds deictic words using the asymmetric [-800ms, +300ms] window', () => {
    const pointer: DciNarrationPointerEvent[] = [
      // User hovered A from 200..600ms, BEFORE saying "this" at 1000..1200ms (800ms lookback!)
      { kind: 'dwell', timeMs: 200, endMs: 600, ref: 'A' },
      // Deselect must NOT bind a word to a node
      { kind: 'deselect', timeMs: 1050, ref: 'B' },
      // User clicked n2 at 1450ms, shortly AFTER "here" ended at 1200ms (within +300ms lookahead!)
      { kind: 'select', timeMs: 1450, ref: 'n2' },
    ];
    const marks: DciInkMark[] = [
      {
        id: 'm1',
        kind: 'arrow',
        startMs: 900,
        endMs: 1500,
        points: [
          [0.1, 0.1],
          [0.8, 0.8],
        ],
        bbox: [0.1, 0.1, 0.7, 0.7],
        fromRef: 'A',
        toRef: 'n2',
      },
    ];

    const aligned = alignTimeline({
      words: [
        { text: 'this', startMs: 1000, endMs: 1200 },
        { text: 'later', startMs: 3000, endMs: 3200 },
      ],
      pointer,
      marks,
    });

    expect(aligned).toEqual([
      {
        text: 'this',
        startMs: 1000,
        endMs: 1200,
        refs: ['A', 'n2'],
        markIds: ['m1'],
      },
      {
        text: 'later',
        startMs: 3000,
        endMs: 3200,
      },
    ]);
  });

  it('respects custom windowMs and preserves confidence', () => {
    const aligned = alignTimeline({
      words: [{ text: 'now', startMs: 1000, endMs: 1100, confidence: 0.92 }],
      pointer: [{ kind: 'dwell', timeMs: 400, endMs: 500, ref: 'A' }],
      marks: [],
      windowMs: [100, 100],
    });
    expect(aligned).toEqual([{ text: 'now', startMs: 1000, endMs: 1100, confidence: 0.92 }]);
  });
});
