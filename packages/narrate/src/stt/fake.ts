import type { SttAdapter, SttLoadOptions, SttStartOptions, SttTranscriptChunk } from './types';

export interface FakeSttStats {
  loaded: boolean;
  pushedSamples: number;
  pcmCleared: boolean;
  aborted: boolean;
  disposed: boolean;
}

export interface FakeSttAdapterOptions {
  id?: string;
  chunks?: SttTranscriptChunk[];
  failLoadWith?: Error;
  failFinishWith?: Error;
}

export interface FakeSttAdapter extends SttAdapter {
  getStats(): FakeSttStats;
}

/** Deterministic in-memory STT adapter for unit and Playwright E2E tests. */
export function createFakeSttAdapter(options: FakeSttAdapterOptions = {}): FakeSttAdapter {
  const chunks = options.chunks ?? [];
  let loaded = false;
  let pushedSamples = 0;
  let pcmCleared = false;
  let aborted = false;
  let disposed = false;
  let onPartial: SttStartOptions['onPartial'];

  return {
    id: options.id ?? 'fake',
    async load(loadOpts?: SttLoadOptions) {
      loadOpts?.onProgress?.({ phase: 'initializing' });
      if (options.failLoadWith) throw options.failLoadWith;
      loaded = true;
      loadOpts?.onProgress?.({ phase: 'ready' });
    },
    async startStream(startOpts: SttStartOptions) {
      aborted = false;
      pcmCleared = false;
      pushedSamples = 0;
      onPartial = startOpts.onPartial;
    },
    pushPcm(chunk: Float32Array) {
      pushedSamples += chunk.length;
      if (onPartial && chunks.length) {
        const first = chunks[0]!;
        onPartial({ ...first, isFinal: false });
      }
    },
    async finishStream(): Promise<SttTranscriptChunk> {
      pcmCleared = true;
      if (options.failFinishWith) throw options.failFinishWith;
      const words = chunks.flatMap((c) => c.words);
      const text = chunks.length
        ? chunks
            .map((c) => c.text)
            .join(' ')
            .trim()
        : '';
      return { text, isFinal: true, words };
    },
    abort() {
      aborted = true;
      pcmCleared = true;
      onPartial = undefined;
    },
    dispose() {
      disposed = true;
      pcmCleared = true;
      onPartial = undefined;
    },
    getStats: () => ({ loaded, pushedSamples, pcmCleared, aborted, disposed }),
  };
}
