/** A single word with monotonic offsets (in ms) from narration start. */
export interface SttWord {
  text: string;
  startMs: number;
  endMs: number;
  confidence?: number;
}

export interface SttLoadProgress {
  phase: 'downloading' | 'caching' | 'initializing' | 'ready';
  loadedBytes?: number;
  totalBytes?: number;
}

export interface SttTranscriptChunk {
  text: string;
  isFinal: boolean;
  words: SttWord[];
}

export interface SttLoadOptions {
  onProgress?: (progress: SttLoadProgress) => void;
  signal?: AbortSignal;
}

export interface SttContextHint {
  title?: string;
  description?: string;
}

export interface SttStartOptions {
  language: string;
  sampleRate: number;
  /** Optional vocabulary biasing hints (passed to `tinyasr_session_set_context`). */
  contextHint?: SttContextHint;
  onPartial?: (chunk: SttTranscriptChunk) => void;
}

/** Pluggable speech-to-text adapter producing word-timestamped transcripts. */
export interface SttAdapter {
  readonly id: string;
  load(options?: SttLoadOptions): Promise<void>;
  startStream(options: SttStartOptions): Promise<void>;
  pushPcm(chunk: Float32Array, offsetMs: number): void;
  finishStream(): Promise<SttTranscriptChunk>;
  abort(): void;
  dispose(): void;
}
