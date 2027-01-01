import type { DciNarrationPointerEvent } from '@samirdamle/dci-protocol';

export interface DwellTrackerOptions {
  /** Minimum hover duration in ms before emitting a `dwell` event. Default `250`. */
  thresholdMs?: number;
  /** Monotonic clock in ms relative to narration start. Default `() => performance.now()`. */
  now?: () => number;
  /** Resolve viewport coordinates to an eligible element or `null`. */
  resolveElement: (clientX: number, clientY: number) => Element | null;
  /** Convert an eligible element to its deduplicated Node Reference, or `null` to ignore. */
  resolveRef: (el: Element) => string | null;
  /** Optional listener invoked when a pointer event is finalized or recorded. */
  onEvent?: (event: DciNarrationPointerEvent) => void;
}

export interface DwellTracker {
  move(clientX: number, clientY: number): void;
  recordSelectionChange(prev: Element[], next: Element[], timeMs?: number): void;
  flush(): void;
  getEvents(): DciNarrationPointerEvent[];
  reset(): void;
  destroy(): void;
}

/**
 * Filter noisy pointer fly-overs using a dwell threshold and record selection diffs
 * as monotonic `dwell`, `select`, and `deselect` events.
 */
export function createDwellTracker(options: DwellTrackerOptions): DwellTracker {
  const thresholdMs = options.thresholdMs ?? 250;
  const now = options.now ?? (() => performance.now());
  const { resolveElement, resolveRef, onEvent } = options;

  let events: DciNarrationPointerEvent[] = [];
  let pendingEl: Element | null = null;
  let pendingStartMs = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let activeDwell: DciNarrationPointerEvent | null = null;

  function emit(ev: DciNarrationPointerEvent) {
    events.push(ev);
    onEvent?.(ev);
  }

  function clearPending() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    pendingEl = null;
  }

  function finalizeActive(endMs: number) {
    if (!activeDwell) return;
    activeDwell.endMs = Math.max(activeDwell.timeMs, endMs);
    onEvent?.(activeDwell);
    activeDwell = null;
  }

  function move(clientX: number, clientY: number) {
    const el = resolveElement(clientX, clientY);
    if (el === pendingEl) return;
    const t = now();
    clearPending();
    finalizeActive(t);
    if (!el) return;

    pendingEl = el;
    pendingStartMs = t;
    timer = setTimeout(() => {
      timer = null;
      if (pendingEl !== el) return;
      const ref = resolveRef(el);
      if (!ref) return;
      const ev: DciNarrationPointerEvent = { kind: 'dwell', timeMs: pendingStartMs, ref };
      events.push(ev);
      activeDwell = ev;
    }, thresholdMs);
  }

  function recordSelectionChange(prev: Element[], next: Element[], timeMs = now()) {
    const prevSet = new Set(prev);
    const nextSet = new Set(next);
    for (const el of next) {
      if (prevSet.has(el)) continue;
      const ref = resolveRef(el);
      if (ref) emit({ kind: 'select', timeMs, ref });
    }
    for (const el of prev) {
      if (nextSet.has(el)) continue;
      const ref = resolveRef(el);
      if (ref) emit({ kind: 'deselect', timeMs, ref });
    }
  }

  function flush() {
    const t = now();
    clearPending();
    finalizeActive(t);
  }

  return {
    move,
    recordSelectionChange,
    flush,
    getEvents: () => events.map((e) => ({ ...e })),
    reset() {
      clearPending();
      activeDwell = null;
      events = [];
    },
    destroy() {
      clearPending();
      activeDwell = null;
    },
  };
}
