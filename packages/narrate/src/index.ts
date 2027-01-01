/**
 * Multimodal narration engine for DCI: coordinate simplification, freehand ink
 * stroke classification, geometric hit-testing, pointer dwell tracking, node
 * reference deduplication, and asymmetric temporal alignment.
 *
 * @packageDocumentation
 * @module @samirdamle/dci-narrate
 */

/** Package version. */
export const VERSION: string = '0.1.0';

export {
  computeBbox,
  normalizePoint,
  rdpSimplify,
  simplifyStroke,
  type Point,
  type SimplifyOptions,
} from './simplify';
export { arrowEndpoints, classifyStroke } from './classify';
export {
  hitTestMark,
  hitTestPoint,
  isPrivateOrInside,
  type HitTestMarkOptions,
  type HitTestMarkResult,
} from './hit-test';
export {
  createNodeRefTable,
  type ExistingSelectionEntry,
  type NodeRefSnapshot,
  type NodeRefTable,
  type NodeRefTableOptions,
} from './refs';
export { createDwellTracker, type DwellTracker, type DwellTrackerOptions } from './dwell';
export { alignTimeline, type AlignTimelineInput } from './align';
export type {
  SttAdapter,
  SttContextHint,
  SttLoadOptions,
  SttLoadProgress,
  SttStartOptions,
  SttTranscriptChunk,
  SttWord,
} from './stt/types';
export {
  createFakeSttAdapter,
  type FakeSttAdapter,
  type FakeSttAdapterOptions,
  type FakeSttStats,
} from './stt/fake';
export {
  createDefaultModelCache,
  createMemoryCache,
  fetchAndCacheModel,
  type FetchAndCacheOptions,
  type ModelCache,
} from './stt/cache';
export {
  clearPcmBuffer,
  createDurationGuard,
  DEFAULT_MAX_DURATION_MS,
  downsampleTo16k,
  DURATION_WARNING_LEAD_MS,
  startMicCapture,
  TARGET_SAMPLE_RATE,
  type DurationGuard,
  type DurationGuardOptions,
  type MicCapture,
} from './stt/audio';
export {
  createTinyAsrEventAccumulator,
  type TinyAsrEvent,
  type TinyAsrEventAccumulator,
  type TinyAsrRawWord,
} from './stt/tinyasr-events';
export {
  createTinyAsrAdapter,
  TINYASR_DEFAULT_MODEL,
  TINYASR_DEFAULT_MODEL_BASE_URL,
  TINYASR_DEFAULT_VAD,
  TINYASR_DEFAULT_WASM_BASE_URL,
  type TinyAsrAdapterOptions,
  type TinyAsrWorkerLike,
} from './stt/tinyasr';
export {
  createWebSpeechAdapter,
  type SpeechRecognitionLike,
  type WebSpeechAdapterOptions,
} from './stt/web-speech';
export {
  buildWireframeSvg,
  captureKeyframeSnapshot,
  collectRedactRects,
  type CaptureDomFn,
  type CaptureDomOptions,
  type CaptureSnapshotOptions,
  type CollectRedactOptions,
  type DomCaptureResult,
  type SnapshotMode,
  type WireframeInput,
  type WireframeNode,
} from './snapshot';
export {
  createNarrationController,
  type NarrationController,
  type NarrationControllerOptions,
  type NarrationInputMode,
  type NarrationSendPayload,
  type NarrationState,
  type NarrationStatus,
} from './controller';
export {
  mountNarrationOverlay,
  type NarrationOverlay,
  type NarrationOverlayOptions,
} from './overlay';
