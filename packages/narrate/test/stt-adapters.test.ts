import { describe, expect, it, vi } from 'vitest';
import {
  createMemoryCache,
  createTinyAsrAdapter,
  createWebSpeechAdapter,
  TINYASR_DEFAULT_MODEL,
  type TinyAsrWorkerLike,
} from '../src/index';

function createMockWorker(): TinyAsrWorkerLike & {
  emit: (msg: unknown) => void;
  crash: (message: string) => void;
  posted: unknown[];
  terminated: boolean;
} {
  let onMessage: ((e: MessageEvent) => void) | null = null;
  let onError: ((e: ErrorEvent) => void) | null = null;
  const posted: unknown[] = [];
  const w = {
    posted,
    terminated: false,
    postMessage(msg: unknown) {
      posted.push(msg);
      const m = msg as { type: string; id?: number };
      if (m.type === 'load') {
        queueMicrotask(() => onMessage?.({ data: { type: 'loaded', id: m.id } } as MessageEvent));
      } else if (m.type === 'start') {
        queueMicrotask(() => onMessage?.({ data: { type: 'started', id: m.id } } as MessageEvent));
      } else if (m.type === 'finish') {
        queueMicrotask(() =>
          onMessage?.({
            data: {
              type: 'events',
              id: m.id,
              ev: [
                {
                  type: 'commit',
                  words: [
                    { text: 'Compare', start: 0.1, end: 0.4 },
                    { text: 'these', start: 0.45, end: 0.7 },
                  ],
                },
              ],
            },
          } as MessageEvent),
        );
      }
    },
    addEventListener(type: string, fn: EventListenerOrEventListenerObject) {
      if (type === 'message') onMessage = fn as (e: MessageEvent) => void;
      if (type === 'error') onError = fn as (e: ErrorEvent) => void;
    },
    removeEventListener(type: string) {
      if (type === 'message') onMessage = null;
      if (type === 'error') onError = null;
    },
    terminate() {
      w.terminated = true;
    },
    emit(data: unknown) {
      onMessage?.({ data } as MessageEvent);
    },
    crash(message: string) {
      onError?.({ message } as ErrorEvent);
    },
  };
  return w;
}

describe('createTinyAsrAdapter', () => {
  it('selects relaxed SIMD when validated and falls back to baseline SIMD128 otherwise', async () => {
    const cache = createMemoryCache();
    await cache.set('wasm:relaxed', new Uint8Array([0, 97, 115, 109]));
    await cache.set(`model:${TINYASR_DEFAULT_MODEL}`, new Uint8Array([1, 2]));
    await cache.set('model:silero_vad.onnx.gz', new Uint8Array([3, 4]));

    const worker = createMockWorker();
    const adapter = createTinyAsrAdapter({
      cache,
      validateWasm: () => true,
      createWorker: () => worker,
    });

    expect(adapter.id).toBe('tinyasr-wasm');
    await adapter.load();
    await adapter.startStream({
      language: 'en',
      sampleRate: 16_000,
      contextHint: { title: 'CRM' },
    });

    const pcm = new Float32Array([0.2, -0.3]);
    adapter.pushPcm(pcm, 0);
    // Input PCM is zeroed after copy/transfer.
    expect(Array.from(pcm)).toEqual([0, 0]);

    const result = await adapter.finishStream();
    expect(result).toEqual({
      text: 'Compare these',
      isFinal: true,
      words: [
        { text: 'Compare', startMs: 100, endMs: 400 },
        { text: 'these', startMs: 450, endMs: 700 },
      ],
    });

    adapter.dispose();
    expect(worker.terminated).toBe(true);
  });

  it('rejects pending finishStream cleanly when worker crashes', async () => {
    const cache = createMemoryCache();
    await cache.set('wasm:baseline', new Uint8Array([0, 97, 115, 109]));
    await cache.set(`model:${TINYASR_DEFAULT_MODEL}`, new Uint8Array([1]));
    await cache.set('model:silero_vad.onnx.gz', new Uint8Array([2]));

    const worker = createMockWorker();
    worker.postMessage = (msg: unknown) => {
      const m = msg as { type: string; id?: number };
      if (m.type === 'load') {
        queueMicrotask(() => worker.emit({ type: 'loaded', id: m.id }));
      } else if (m.type === 'start') {
        queueMicrotask(() => worker.emit({ type: 'started', id: m.id }));
      } else if (m.type === 'finish') {
        queueMicrotask(() => worker.crash('OOM in worker'));
      }
    };

    const adapter = createTinyAsrAdapter({
      cache,
      validateWasm: () => false,
      fetchImpl: vi.fn(
        async () => new Response(new Uint8Array([0, 97, 115, 109]), { status: 200 }),
      ),
      createWorker: () => worker,
    });

    await adapter.load();
    await adapter.startStream({ language: 'en', sampleRate: 16_000 });
    await expect(adapter.finishStream()).rejects.toThrow('OOM in worker');
    expect(worker.terminated).toBe(true);
  });
});

describe('createWebSpeechAdapter', () => {
  it('wraps SpeechRecognition and interpolates word timestamps evenly', async () => {
    const ref: { current: { lang: string } | null } = { current: null };

    class FakeRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      constructor() {
        ref.current = this;
      }
      start() {}
      stop() {
        this.onresult?.({
          resultIndex: 0,
          results: [Object.assign([{ transcript: 'Explain this chart' }], { isFinal: true })],
        });
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }

    let nowMs = 0;
    const adapter = createWebSpeechAdapter({
      Recognition: FakeRecognition,
      now: () => nowMs,
    });
    expect(adapter.id).toBe('web-speech');
    await adapter.load();
    await adapter.startStream({ language: 'en-US', sampleRate: 16_000 });
    nowMs = 900;
    const result = await adapter.finishStream();

    expect(ref.current?.lang).toBe('en-US');
    expect(result.text).toBe('Explain this chart');
    expect(result.words).toEqual([
      { text: 'Explain', startMs: 0, endMs: 300 },
      { text: 'this', startMs: 300, endMs: 600 },
      { text: 'chart', startMs: 600, endMs: 900 },
    ]);
    adapter.abort();
    adapter.dispose();
  });

  it('rejects load() when SpeechRecognition is unavailable', async () => {
    const adapter = createWebSpeechAdapter({ Recognition: null });
    await expect(adapter.load()).rejects.toThrow('SpeechRecognition');
  });
});
