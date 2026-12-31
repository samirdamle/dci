import type {
  DciInkMark,
  DciNarrationPointerEvent,
  DciNarrationWord,
} from '@samirdamle/dci-protocol';

export interface AlignTimelineInput {
  words: Array<Pick<DciNarrationWord, 'text' | 'startMs' | 'endMs' | 'confidence'>>;
  pointer: DciNarrationPointerEvent[];
  marks: DciInkMark[];
  /** Asymmetric `[lookbackMs, lookaheadMs]` window. Default `[800, 300]`. */
  windowMs?: [number, number];
}

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number): boolean =>
  aStart <= bEnd && bStart <= aEnd;

function addUnique(list: string[], value: string | undefined) {
  if (value && !list.includes(value)) list.push(value);
}

/**
 * Bind transcribed words to overlapping pointer dwells, selections, and ink marks
 * using an asymmetric lookback/lookahead window (pointing usually precedes speech).
 */
export function alignTimeline(input: AlignTimelineInput): DciNarrationWord[] {
  const [lookbackMs, lookaheadMs] = input.windowMs ?? [800, 300];
  return input.words.map((w) => {
    const winStart = w.startMs - lookbackMs;
    const winEnd = w.endMs + lookaheadMs;
    const refs: string[] = [];
    const markIds: string[] = [];

    for (const ev of input.pointer) {
      if (ev.kind === 'deselect') continue;
      const evEnd = ev.endMs ?? ev.timeMs;
      if (overlaps(winStart, winEnd, ev.timeMs, evEnd)) addUnique(refs, ev.ref);
    }

    for (const m of input.marks) {
      if (!overlaps(winStart, winEnd, m.startMs, m.endMs)) continue;
      addUnique(markIds, m.id);
      addUnique(refs, m.fromRef);
      addUnique(refs, m.toRef);
      for (const r of m.refs ?? []) addUnique(refs, r);
    }

    return {
      text: w.text,
      startMs: w.startMs,
      endMs: w.endMs,
      ...(w.confidence !== undefined ? { confidence: w.confidence } : {}),
      ...(refs.length ? { refs } : {}),
      ...(markIds.length ? { markIds } : {}),
    };
  });
}
