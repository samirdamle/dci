import type { SttTranscriptChunk, SttWord } from './types';

export interface TinyAsrRawWord {
  text: string;
  start: number;
  end: number;
}

export type TinyAsrEvent =
  | { type: 'commit'; words: TinyAsrRawWord[] }
  | { type: 'replace'; words: TinyAsrRawWord[] }
  | { type: 'partial'; open: TinyAsrRawWord[]; tail: TinyAsrRawWord[] }
  | { type: 'eou'; at: number; p: number };

const toSttWord = (w: TinyAsrRawWord): SttWord => ({
  text: w.text,
  startMs: Math.max(0, Math.round(w.start * 1000)),
  endMs: Math.max(0, Math.round(w.end * 1000)),
});

export interface TinyAsrEventAccumulator {
  push(events: TinyAsrEvent[]): void;
  snapshot(isFinal: boolean): SttTranscriptChunk;
  reset(): void;
}

/**
 * Pure accumulator for TinyASR's JSON event stream (`commit`, `replace`, `partial`, `eou`).
 * Converts seconds from TinyASR into rounded millisecond offsets.
 */
export function createTinyAsrEventAccumulator(): TinyAsrEventAccumulator {
  let committed: SttWord[] = [];
  let partial: SttWord[] = [];

  return {
    push(events) {
      for (const ev of events) {
        if (ev.type === 'commit') {
          committed.push(...ev.words.map(toSttWord));
          partial = [];
        } else if (ev.type === 'replace') {
          committed = ev.words.map(toSttWord);
          partial = [];
        } else if (ev.type === 'partial') {
          partial = [...ev.open, ...ev.tail].map(toSttWord);
        }
      }
    },
    snapshot(isFinal) {
      const words = isFinal ? committed.slice() : [...committed, ...partial];
      const text = words
        .map((w) => w.text)
        .join(' ')
        .trim();
      return { text, isFinal, words };
    },
    reset() {
      committed = [];
      partial = [];
    },
  };
}
