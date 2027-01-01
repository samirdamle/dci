import type { SttAdapter, SttStartOptions, SttTranscriptChunk, SttWord } from './types';

interface SpeechResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<SpeechResultLike> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export interface WebSpeechAdapterOptions {
  /** Injectable constructor for testing (defaults to global `SpeechRecognition` / `webkitSpeechRecognition`). */
  Recognition?: (new () => SpeechRecognitionLike) | null;
  now?: () => number;
}

function interpolateWords(text: string, startMs: number, endMs: number): SttWord[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const step = Math.max(1, endMs - startMs) / tokens.length;
  return tokens.map((token, i) => ({
    text: token,
    startMs: Math.round(startMs + i * step),
    endMs: Math.round(startMs + (i + 1) * step),
  }));
}

function resolveRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return g.SpeechRecognition ?? g.webkitSpeechRecognition ?? null;
}

/**
 * Optional Web Speech API fallback adapter. Produces approximate word timestamps
 * interpolated evenly across each finalized utterance segment.
 */
export function createWebSpeechAdapter(options: WebSpeechAdapterOptions = {}): SttAdapter {
  const now = options.now ?? (() => performance.now());
  const ctor = options.Recognition === undefined ? resolveRecognitionCtor() : options.Recognition;

  let recognition: SpeechRecognitionLike | null = null;
  let words: SttWord[] = [];
  let textParts: string[] = [];
  let sessionStart = 0;
  let lastSegmentEnd = 0;
  let resolveFinish: ((chunk: SttTranscriptChunk) => void) | null = null;

  function finishNow() {
    if (!resolveFinish) return;
    const done = resolveFinish;
    resolveFinish = null;
    done({ text: textParts.join(' ').trim(), isFinal: true, words: words.slice() });
  }

  return {
    id: 'web-speech',
    async load() {
      if (!ctor) throw new Error('SpeechRecognition API is not available in this browser');
    },
    async startStream(startOpts: SttStartOptions) {
      if (!ctor) throw new Error('SpeechRecognition API is not available in this browser');
      words = [];
      textParts = [];
      sessionStart = now();
      lastSegmentEnd = 0;
      recognition = new ctor();
      recognition.lang = startOpts.language;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const r = event.results[i];
          if (!r) continue;
          const transcript = r[0].transcript.trim();
          const elapsed = Math.max(lastSegmentEnd, Math.round(now() - sessionStart));
          if (r.isFinal && transcript) {
            words.push(...interpolateWords(transcript, lastSegmentEnd, elapsed));
            textParts.push(transcript);
            lastSegmentEnd = elapsed;
          } else if (startOpts.onPartial && transcript) {
            const partialWords = [
              ...words,
              ...interpolateWords(transcript, lastSegmentEnd, elapsed),
            ];
            startOpts.onPartial({
              text: [...textParts, transcript].join(' ').trim(),
              isFinal: false,
              words: partialWords,
            });
          }
        }
      };
      recognition.onend = () => finishNow();
      recognition.onerror = () => finishNow();
      recognition.start();
    },
    pushPcm() {
      // Browser SpeechRecognition captures directly from the system microphone.
    },
    finishStream() {
      if (!recognition) return Promise.resolve({ text: '', isFinal: true, words: [] });
      return new Promise<SttTranscriptChunk>((resolve) => {
        resolveFinish = resolve;
        recognition!.stop();
      });
    },
    abort() {
      recognition?.abort();
      recognition = null;
      resolveFinish = null;
    },
    dispose() {
      recognition?.abort();
      recognition = null;
      resolveFinish = null;
    },
  };
}
