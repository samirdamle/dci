import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDwellTracker } from '../src/index';

describe('createDwellTracker', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ignores quick fly-overs shorter than dwellThresholdMs and emits sustained dwells', () => {
    let clock = 0;
    const nodeA = document.createElement('div');
    const nodeB = document.createElement('div');
    const tracker = createDwellTracker({
      thresholdMs: 250,
      now: () => clock,
      resolveElement: (x) => (x < 200 ? nodeA : x < 400 ? nodeB : null),
      resolveRef: (el) => (el === nodeA ? 'A' : el === nodeB ? 'n1' : null),
    });

    // Quick fly-over on nodeA (100ms < 250ms)
    tracker.move(100, 50);
    clock = 100;
    vi.advanceTimersByTime(100);

    // Move to nodeB and dwell for 500ms
    tracker.move(250, 50);
    clock = 350;
    vi.advanceTimersByTime(250);
    clock = 600;
    vi.advanceTimersByTime(250);

    // Leave to empty space
    tracker.move(500, 50);

    expect(tracker.getEvents()).toEqual([{ kind: 'dwell', timeMs: 100, endMs: 600, ref: 'n1' }]);
  });

  it('finalizes an active dwell on flush() and records select/deselect diffs', () => {
    let clock = 0;
    const nodeA = document.createElement('div');
    const nodeB = document.createElement('div');
    const tracker = createDwellTracker({
      thresholdMs: 200,
      now: () => clock,
      resolveElement: () => nodeA,
      resolveRef: (el) => (el === nodeA ? 'A' : 'B'),
    });

    tracker.move(10, 10);
    clock = 400;
    vi.advanceTimersByTime(400);
    tracker.flush();

    tracker.recordSelectionChange([nodeA], [nodeA, nodeB], 450);
    tracker.recordSelectionChange([nodeA, nodeB], [nodeB], 500);

    expect(tracker.getEvents()).toEqual([
      { kind: 'dwell', timeMs: 0, endMs: 400, ref: 'A' },
      { kind: 'select', timeMs: 450, ref: 'B' },
      { kind: 'deselect', timeMs: 500, ref: 'A' },
    ]);

    tracker.reset();
    expect(tracker.getEvents()).toEqual([]);
    tracker.destroy();
  });
});
