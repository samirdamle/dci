import { clearPcmBuffer } from './audio';
import { createDefaultModelCache, fetchAndCacheModel, type ModelCache } from './cache';
import { createTinyAsrEventAccumulator, type TinyAsrEvent } from './tinyasr-events';
import type { SttAdapter, SttLoadOptions, SttStartOptions, SttTranscriptChunk } from './types';

/** Verified default English-capable regional model pack from `TelegramMessenger/TinyASR`. */
export const TINYASR_DEFAULT_MODEL = 'en-es-it-pt.tzf.gz';
/** Verified default Silero VAD companion pack from `TelegramMessenger/TinyASR`. */
export const TINYASR_DEFAULT_VAD = 'silero_vad.onnx.gz';
/** Default Hugging Face base URL hosting TinyASR model packs. */
export const TINYASR_DEFAULT_MODEL_BASE_URL =
  'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models';
/** Default raw GitHub base URL hosting single-threaded TinyASR WASM builds. */
export const TINYASR_DEFAULT_WASM_BASE_URL =
  'https://raw.githubusercontent.com/dkaraush/tinyasr/main/web';

export interface TinyAsrWorkerLike {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  terminate(): void;
}

export interface TinyAsrAdapterOptions {
  /** Base URL serving `tinyasr-relaxed.wasm` and `tinyasr.wasm`. */
  wasmBaseUrl?: string;
  /** Base URL serving `.tzf.gz` model packs and `silero_vad.onnx.gz`. */
  modelBaseUrl?: string;
  /** Model filename (default `en-es-it-pt.tzf.gz`; no standalone `en.tzf.gz` exists). */
  modelFile?: string;
  /** VAD filename (default `silero_vad.onnx.gz`). */
  vadFile?: string;
  /** Custom persistent cache (defaults to OPFS -> IndexedDB -> memory). */
  cache?: ModelCache;
  fetchImpl?: typeof fetch;
  /** Injectable WASM feature validator (defaults to `WebAssembly.validate`). */
  validateWasm?: (bytes: Uint8Array) => boolean;
  /** Injectable worker factory for testing or custom bundling. */
  createWorker?: () => TinyAsrWorkerLike;
}

// Inline single-threaded TinyASR worker (zero COOP/COEP headers required).
const WORKER_SCRIPT = `
let ex = null, M = 0, S = 0;
const dec = new TextDecoder(), enc = new TextEncoder();
const cstr = (p) => {
  const m = new Uint8Array(ex.memory.buffer);
  let e = p; while (m[e]) e++;
  return dec.decode(m.subarray(p, e));
};
const withBytes = (b, fn) => {
  const p = ex.tinyasr_alloc(b.length);
  new Uint8Array(ex.memory.buffer, p, b.length).set(b);
  try { return fn(p, b.length); } finally { ex.tinyasr_dealloc(p, b.length); }
};
const withCstr = (s, fn) => {
  const b = enc.encode(s + '\\0');
  return withBytes(b, (p) => fn(p));
};
onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      const mod = new WebAssembly.Module(data.wasm);
      ex = new WebAssembly.Instance(mod, { env: { now: () => performance.now() / 1000 } }).exports;
      const err = ex.tinyasr_alloc(256);
      try {
        M = withBytes(data.asr, (ap, al) => withBytes(data.vad, (vp, vl) => ex.tinyasr_load(ap, al, vp, vl, err, 256)));
        if (!M) throw new Error(cstr(err) || 'tinyasr_load failed');
      } finally { ex.tinyasr_dealloc(err, 256); }
      postMessage({ type: 'loaded', id: data.id });
    } else if (data.type === 'start') {
      if (S) { ex.tinyasr_session_free(S); S = 0; }
      const err = ex.tinyasr_alloc(256);
      try {
        S = withCstr(data.lang, (lp) => ex.tinyasr_session_new(M, lp, ex.tinyasr_clock(), 0, 0, err, 256));
        if (!S) throw new Error(cstr(err) || 'tinyasr_session_new failed');
      } finally { ex.tinyasr_dealloc(err, 256); }
      if (data.contextHint && (data.contextHint.title || data.contextHint.description)) {
        withCstr(data.contextHint.title || '', (tp) =>
          withCstr(data.contextHint.description || '', (dp) =>
            withCstr('', (cp) => ex.tinyasr_session_set_context(S, tp, dp, cp, 0))));
      }
      postMessage({ type: 'started', id: data.id });
    } else if (data.type === 'push' && S) {
      const pcm = data.pcm;
      const p = ex.tinyasr_alloc(pcm.byteLength);
      new Float32Array(ex.memory.buffer, p, pcm.length).set(pcm);
      let raw = '[]';
      try { raw = cstr(ex.tinyasr_session_push(S, p, pcm.length)); }
      finally { pcm.fill(0); ex.tinyasr_dealloc(p, pcm.byteLength); }
      postMessage({ type: 'events', ev: JSON.parse(raw) });
    } else if (data.type === 'finish') {
      const raw = S ? cstr(ex.tinyasr_session_finish(S)) : '[]';
      if (S) { ex.tinyasr_session_free(S); S = 0; }
      postMessage({ type: 'events', id: data.id, ev: JSON.parse(raw) });
    } else if (data.type === 'abort') {
      if (S) { ex.tinyasr_session_free(S); S = 0; }
    }
  } catch (e) {
    postMessage({ type: 'error', id: data.id, message: e && e.message ? e.message : String(e) });
  }
};
`;

function defaultCreateWorker(): TinyAsrWorkerLike {
  const url = URL.createObjectURL(new Blob([WORKER_SCRIPT], { type: 'text/javascript' }));
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  return worker;
}

/**
 * Create a single-threaded TinyASR WASM adapter running inside a Web Worker.
 * Requires no `COOP`/`COEP` headers (see ADR 0001).
 */
export function createTinyAsrAdapter(options: TinyAsrAdapterOptions = {}): SttAdapter {
  const wasmBase = (options.wasmBaseUrl ?? TINYASR_DEFAULT_WASM_BASE_URL).replace(/\/$/, '');
  const modelBase = (options.modelBaseUrl ?? TINYASR_DEFAULT_MODEL_BASE_URL).replace(/\/$/, '');
  const modelFile = options.modelFile ?? TINYASR_DEFAULT_MODEL;
  const vadFile = options.vadFile ?? TINYASR_DEFAULT_VAD;
  const cache = options.cache ?? createDefaultModelCache();
  const validateWasm =
    options.validateWasm ?? ((b: Uint8Array) => WebAssembly.validate(new Uint8Array(b)));
  const makeWorker = options.createWorker ?? defaultCreateWorker;

  let worker: TinyAsrWorkerLike | null = null;
  let nextId = 1;
  let onPartial: SttStartOptions['onPartial'];
  const acc = createTinyAsrEventAccumulator();
  const pending = new Map<number, { resolve: () => void; reject: (err: Error) => void }>();

  function failAll(err: Error) {
    for (const [, p] of pending) p.reject(err);
    pending.clear();
  }

  function terminateWorker() {
    if (!worker) return;
    worker.removeEventListener('message', handleMessage);
    worker.removeEventListener('error', handleError);
    worker.terminate();
    worker = null;
  }

  const handleMessage = (event: Event) => {
    const data = (event as MessageEvent).data as {
      type: string;
      id?: number;
      ev?: TinyAsrEvent[];
      message?: string;
    };
    if (data.type === 'events' && Array.isArray(data.ev)) {
      acc.push(data.ev);
      if (data.id === undefined) onPartial?.(acc.snapshot(false));
      else pending.get(data.id)?.resolve();
      if (data.id !== undefined) pending.delete(data.id);
    } else if (data.type === 'error') {
      const err = new Error(data.message ?? 'TinyASR worker error');
      if (data.id !== undefined) {
        pending.get(data.id)?.reject(err);
        pending.delete(data.id);
      } else {
        failAll(err);
      }
    } else if (data.id !== undefined) {
      pending.get(data.id)?.resolve();
      pending.delete(data.id);
    }
  };

  const handleError = (event: Event) => {
    const message = (event as ErrorEvent).message || 'TinyASR worker crashed';
    terminateWorker();
    failAll(new Error(message));
  };

  function request(msg: Record<string, unknown>): Promise<void> {
    if (!worker) return Promise.reject(new Error('TinyASR worker is not loaded'));
    const id = nextId++;
    return new Promise<void>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      worker!.postMessage({ ...msg, id });
    });
  }

  async function selectWasm(loadOpts?: SttLoadOptions): Promise<Uint8Array> {
    const common = {
      cache,
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
      ...(loadOpts?.onProgress ? { onProgress: loadOpts.onProgress } : {}),
      ...(loadOpts?.signal ? { signal: loadOpts.signal } : {}),
    };
    try {
      const relaxed = await fetchAndCacheModel({
        url: `${wasmBase}/tinyasr-relaxed.wasm`,
        cacheKey: 'wasm:relaxed',
        ...common,
      });
      if (validateWasm(relaxed)) return relaxed;
    } catch {
      // Fall back to baseline SIMD128 binary.
    }
    return fetchAndCacheModel({
      url: `${wasmBase}/tinyasr.wasm`,
      cacheKey: 'wasm:baseline',
      ...common,
    });
  }

  return {
    id: 'tinyasr-wasm',
    async load(loadOpts?: SttLoadOptions) {
      if (worker) {
        loadOpts?.onProgress?.({ phase: 'ready' });
        return;
      }
      const common = {
        cache,
        ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
        ...(loadOpts?.onProgress ? { onProgress: loadOpts.onProgress } : {}),
        ...(loadOpts?.signal ? { signal: loadOpts.signal } : {}),
      };
      const [wasm, asr, vad] = await Promise.all([
        selectWasm(loadOpts),
        fetchAndCacheModel({
          url: `${modelBase}/${modelFile}`,
          cacheKey: `model:${modelFile}`,
          ...common,
          gunzip: true,
        }),
        fetchAndCacheModel({
          url: `${modelBase}/${vadFile}`,
          cacheKey: `model:${vadFile}`,
          ...common,
          gunzip: true,
        }),
      ]);
      loadOpts?.onProgress?.({ phase: 'initializing' });
      worker = makeWorker();
      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);
      await request({ type: 'load', wasm, asr, vad });
      loadOpts?.onProgress?.({ phase: 'ready' });
    },
    async startStream(startOpts: SttStartOptions) {
      acc.reset();
      onPartial = startOpts.onPartial;
      await request({
        type: 'start',
        lang: startOpts.language,
        contextHint: startOpts.contextHint,
      });
    },
    pushPcm(chunk: Float32Array) {
      if (!worker) {
        clearPcmBuffer(chunk);
        return;
      }
      const copy = chunk.slice();
      clearPcmBuffer(chunk);
      worker.postMessage({ type: 'push', pcm: copy }, [copy.buffer]);
    },
    async finishStream(): Promise<SttTranscriptChunk> {
      await request({ type: 'finish' });
      onPartial = undefined;
      return acc.snapshot(true);
    },
    abort() {
      onPartial = undefined;
      acc.reset();
      worker?.postMessage({ type: 'abort' });
    },
    dispose() {
      onPartial = undefined;
      acc.reset();
      failAll(new Error('TinyASR adapter disposed'));
      terminateWorker();
    },
  };
}
