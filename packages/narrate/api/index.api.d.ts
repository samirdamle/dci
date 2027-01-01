import { DciInkKind, DciContextNode, DciNarrationNodeRef, DciNarrationPointerEvent, DciNarrationWord, DciInkMark, DciKeyframeSnapshot, DciNarration } from '@samirdamle/dci-protocol';
import { ContextOptions, Rect } from '@samirdamle/dci-core';

/** A 2D coordinate tuple `[x, y]`. */
type Point = [number, number];
interface SimplifyOptions {
    /** Ramer-Douglas-Peucker tolerance in normalized `[0, 1]` space. Default `0.004`. */
    epsilon?: number;
    /** Maximum number of points kept in the output stroke. Default `128`. */
    maxPoints?: number;
}
/** Normalize viewport CSS pixels into `[0, 1]` rounded to 3 decimals. */
declare function normalizePoint(x: number, y: number, width: number, height: number): Point;
/** Ramer-Douglas-Peucker polyline simplification. */
declare function rdpSimplify(points: Point[], epsilon?: number): Point[];
/** Simplify a normalized stroke with RDP, cap its length, and round coordinates to 3 decimals. */
declare function simplifyStroke(points: Point[], options?: SimplifyOptions): Point[];
/** Axis-aligned bounding box `[x, y, width, height]` rounded to 3 decimals. */
declare function computeBbox(points: Point[]): [number, number, number, number];

/** Deterministically classify a normalized freehand stroke into an ink mark kind. */
declare function classifyStroke(points: Point[]): DciInkKind;
/** Return the `[start, tip]` endpoints for an arrow stroke (or `[first, last]` otherwise). */
declare function arrowEndpoints(points: Point[]): [Point, Point];

interface HitTestMarkOptions {
    root?: Element;
    attribute?: string;
    fallback?: boolean;
    windowSelectLevel?: 'leaf' | 'top';
    viewport?: {
        width: number;
        height: number;
    };
    scroll?: {
        x: number;
        y: number;
    };
}
interface HitTestMarkResult {
    elements: Element[];
    fromElement?: Element | null;
    toElement?: Element | null;
}
/** True when `el` is a password input, a `private: true` DCI node, or inside one. */
declare function isPrivateOrInside(el: Element, attribute?: string): boolean;
/** Resolve a viewport client point to the nearest non-private DCI node (or fallback element). */
declare function hitTestPoint(clientX: number, clientY: number, options?: Pick<HitTestMarkOptions, 'root' | 'attribute' | 'fallback'>): Element | null;
/** Hit-test a completed ink mark against non-private DCI nodes in `root`. */
declare function hitTestMark(mark: {
    kind: DciInkKind;
    points: Point[];
}, options?: HitTestMarkOptions): HitTestMarkResult;

interface ExistingSelectionEntry {
    element: Element;
    marker?: string;
}
interface NodeRefTableOptions {
    contextOptions?: ContextOptions;
    existingSelection?: ExistingSelectionEntry[];
}
interface NodeRefSnapshot {
    context: DciContextNode[];
    nodes: DciNarrationNodeRef[];
}
interface NodeRefTable {
    /** Register an element and return its deduplicated `ref`, or `null` if private/ineligible. */
    register(el: Element): string | null;
    /** Return the existing `ref` for `el` without registering it. */
    refFor(el: Element): string | null;
    /** Return the current deduplicated `context` and `nodes` arrays. */
    snapshot(): NodeRefSnapshot;
    reset(): void;
}
/**
 * Deduplicate elements into `DciContextNode[]` and `DciNarrationNodeRef[]`.
 * Reuses existing selection markers (`A`, `B`, …) and assigns `n1`, `n2`, … for new nodes.
 */
declare function createNodeRefTable(options?: NodeRefTableOptions): NodeRefTable;

interface DwellTrackerOptions {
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
interface DwellTracker {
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
declare function createDwellTracker(options: DwellTrackerOptions): DwellTracker;

interface AlignTimelineInput {
    words: Array<Pick<DciNarrationWord, 'text' | 'startMs' | 'endMs' | 'confidence'>>;
    pointer: DciNarrationPointerEvent[];
    marks: DciInkMark[];
    /** Asymmetric `[lookbackMs, lookaheadMs]` window. Default `[800, 300]`. */
    windowMs?: [number, number];
}
/**
 * Bind transcribed words to overlapping pointer dwells, selections, and ink marks
 * using an asymmetric lookback/lookahead window (pointing usually precedes speech).
 */
declare function alignTimeline(input: AlignTimelineInput): DciNarrationWord[];

/** A single word with monotonic offsets (in ms) from narration start. */
interface SttWord {
    text: string;
    startMs: number;
    endMs: number;
    confidence?: number;
}
interface SttLoadProgress {
    phase: 'downloading' | 'caching' | 'initializing' | 'ready';
    loadedBytes?: number;
    totalBytes?: number;
}
interface SttTranscriptChunk {
    text: string;
    isFinal: boolean;
    words: SttWord[];
}
interface SttLoadOptions {
    onProgress?: (progress: SttLoadProgress) => void;
    signal?: AbortSignal;
}
interface SttContextHint {
    title?: string;
    description?: string;
}
interface SttStartOptions {
    language: string;
    sampleRate: number;
    /** Optional vocabulary biasing hints (passed to `tinyasr_session_set_context`). */
    contextHint?: SttContextHint;
    onPartial?: (chunk: SttTranscriptChunk) => void;
}
/** Pluggable speech-to-text adapter producing word-timestamped transcripts. */
interface SttAdapter {
    readonly id: string;
    load(options?: SttLoadOptions): Promise<void>;
    startStream(options: SttStartOptions): Promise<void>;
    pushPcm(chunk: Float32Array, offsetMs: number): void;
    finishStream(): Promise<SttTranscriptChunk>;
    abort(): void;
    dispose(): void;
}

interface FakeSttStats {
    loaded: boolean;
    pushedSamples: number;
    pcmCleared: boolean;
    aborted: boolean;
    disposed: boolean;
}
interface FakeSttAdapterOptions {
    id?: string;
    chunks?: SttTranscriptChunk[];
    failLoadWith?: Error;
    failFinishWith?: Error;
}
interface FakeSttAdapter extends SttAdapter {
    getStats(): FakeSttStats;
}
/** Deterministic in-memory STT adapter for unit and Playwright E2E tests. */
declare function createFakeSttAdapter(options?: FakeSttAdapterOptions): FakeSttAdapter;

interface ModelCache {
    get(key: string): Promise<Uint8Array | null>;
    set(key: string, bytes: Uint8Array): Promise<void>;
    delete(key: string): Promise<void>;
}
/** Simple in-memory model cache (used in tests and as last-resort fallback). */
declare function createMemoryCache(): ModelCache;
/** Return the best available persistent model cache (OPFS -> IndexedDB -> memory). */
declare function createDefaultModelCache(): ModelCache;
interface FetchAndCacheOptions {
    url: string;
    cacheKey: string;
    cache: ModelCache;
    fetchImpl?: typeof fetch;
    onProgress?: (progress: SttLoadProgress) => void;
    signal?: AbortSignal;
    /** Decompress gzip payloads via `DecompressionStream` before returning. Default `false`. */
    gunzip?: boolean;
}
/** Load bytes from cache or fetch once with streaming progress and best-effort caching. */
declare function fetchAndCacheModel(options: FetchAndCacheOptions): Promise<Uint8Array>;

/** Default maximum recording duration (2 minutes). */
declare const DEFAULT_MAX_DURATION_MS = 120000;
/** Default lead time before `maxDurationMs` to emit a countdown warning (15 seconds). */
declare const DURATION_WARNING_LEAD_MS = 15000;
/** Sample rate required by TinyASR and Silero VAD. */
declare const TARGET_SAMPLE_RATE = 16000;
/** Zero out a PCM buffer in place so raw audio does not linger in memory. */
declare function clearPcmBuffer(buffer: Float32Array): void;
/** Downsample mono float PCM to 16 kHz via linear interpolation. */
declare function downsampleTo16k(samples: Float32Array, inputSampleRate: number): Float32Array;
interface DurationGuardOptions {
    maxDurationMs?: number;
    warningLeadMs?: number;
    onWarning?: (remainingMs: number) => void;
    onLimit: () => void;
}
interface DurationGuard {
    start(): void;
    stop(): void;
}
/** Timer guard that warns before `maxDurationMs` and stops recording at the limit. */
declare function createDurationGuard(options: DurationGuardOptions): DurationGuard;
interface MicCapture {
    readonly sampleRate: number;
    stop(): void;
}
/** Capture microphone audio via `AudioWorklet`, resampled to 16 kHz mono PCM. */
declare function startMicCapture(onChunk: (pcm16k: Float32Array, offsetMs: number) => void): Promise<MicCapture>;

interface TinyAsrRawWord {
    text: string;
    start: number;
    end: number;
}
type TinyAsrEvent = {
    type: 'commit';
    words: TinyAsrRawWord[];
} | {
    type: 'replace';
    words: TinyAsrRawWord[];
} | {
    type: 'partial';
    open: TinyAsrRawWord[];
    tail: TinyAsrRawWord[];
} | {
    type: 'eou';
    at: number;
    p: number;
};
interface TinyAsrEventAccumulator {
    push(events: TinyAsrEvent[]): void;
    snapshot(isFinal: boolean): SttTranscriptChunk;
    reset(): void;
}
/**
 * Pure accumulator for TinyASR's JSON event stream (`commit`, `replace`, `partial`, `eou`).
 * Converts seconds from TinyASR into rounded millisecond offsets.
 */
declare function createTinyAsrEventAccumulator(): TinyAsrEventAccumulator;

/** Verified default English-capable regional model pack from `TelegramMessenger/TinyASR`. */
declare const TINYASR_DEFAULT_MODEL = "en-es-it-pt.tzf.gz";
/** Verified default Silero VAD companion pack from `TelegramMessenger/TinyASR`. */
declare const TINYASR_DEFAULT_VAD = "silero_vad.onnx.gz";
/** Default Hugging Face base URL hosting TinyASR model packs. */
declare const TINYASR_DEFAULT_MODEL_BASE_URL = "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models";
/** Default raw GitHub base URL hosting single-threaded TinyASR WASM builds. */
declare const TINYASR_DEFAULT_WASM_BASE_URL = "https://raw.githubusercontent.com/dkaraush/tinyasr/main/web";
interface TinyAsrWorkerLike {
    postMessage(message: unknown, transfer?: Transferable[]): void;
    addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
    removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
    terminate(): void;
}
interface TinyAsrAdapterOptions {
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
/**
 * Create a single-threaded TinyASR WASM adapter running inside a Web Worker.
 * Requires no `COOP`/`COEP` headers (see ADR 0001).
 */
declare function createTinyAsrAdapter(options?: TinyAsrAdapterOptions): SttAdapter;

interface SpeechResultLike {
    isFinal: boolean;
    0: {
        transcript: string;
    };
}
interface SpeechRecognitionLike {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((event: {
        resultIndex: number;
        results: ArrayLike<SpeechResultLike>;
    }) => void) | null;
    onend: (() => void) | null;
    onerror: ((event: {
        error?: string;
    }) => void) | null;
    start(): void;
    stop(): void;
    abort(): void;
}
interface WebSpeechAdapterOptions {
    /** Injectable constructor for testing (defaults to global `SpeechRecognition` / `webkitSpeechRecognition`). */
    Recognition?: (new () => SpeechRecognitionLike) | null;
    now?: () => number;
}
/**
 * Optional Web Speech API fallback adapter. Produces approximate word timestamps
 * interpolated evenly across each finalized utterance segment.
 */
declare function createWebSpeechAdapter(options?: WebSpeechAdapterOptions): SttAdapter;

type SnapshotMode = 'auto' | 'always' | 'never';
interface DomCaptureResult {
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    data: string;
}
interface CaptureDomOptions {
    redactRects: Rect[];
    width: number;
    height: number;
}
type CaptureDomFn = (options: CaptureDomOptions) => Promise<DomCaptureResult>;
interface WireframeNode {
    ref: string;
    label?: string;
    rect?: [number, number, number, number];
}
interface CollectRedactOptions {
    attribute?: string;
    redactSelectors?: string[];
}
/** Collect viewport bounding rects for private nodes, password inputs, and custom selectors. */
declare function collectRedactRects(root: Element, options?: CollectRedactOptions): Rect[];
interface WireframeInput {
    id: string;
    timeMs: number;
    width: number;
    height: number;
    nodes: WireframeNode[];
    marks: DciInkMark[];
    redactRects: Rect[];
}
/** Build a schematic SVG snapshot containing only non-private node boxes, labels, ink, and masks. */
declare function buildWireframeSvg(input: WireframeInput): DciKeyframeSnapshot;
interface CaptureSnapshotOptions {
    root?: Element;
    attribute?: string;
    redactSelectors?: string[];
    mode?: SnapshotMode;
    timeMs: number;
    viewport: {
        width: number;
        height: number;
    };
    nodes: WireframeNode[];
    marks: DciInkMark[];
    captureDom?: CaptureDomFn;
    maxBytes?: number;
    id?: string;
}
/**
 * Capture an optional redacted keyframe snapshot. Uses the pluggable `captureDom`
 * hook when provided and falls back to a schematic wireframe SVG if absent or failing.
 * Never calls `getDisplayMedia()`.
 */
declare function captureKeyframeSnapshot(options: CaptureSnapshotOptions): Promise<DciKeyframeSnapshot | null>;

type NarrationStatus = 'idle' | 'loading-model' | 'recording' | 'transcribing' | 'review' | 'sending' | 'error';
type NarrationInputMode = 'point' | 'draw';
interface NarrationSendPayload {
    prompt: string;
    context: DciContextNode[];
    narration: DciNarration;
}
interface NarrationState {
    status: NarrationStatus;
    inputMode: NarrationInputMode;
    loadProgress: SttLoadProgress | null;
    draft: string;
    words: DciNarrationWord[];
    nodes: DciNarrationNodeRef[];
    context: DciContextNode[];
    marks: DciInkMark[];
    snapshot: DciKeyframeSnapshot | null;
    warningRemainingMs: number | null;
    error: string | null;
    announcement: string;
}
interface NarrationControllerOptions {
    stt: SttAdapter;
    root?: Element;
    attribute?: string;
    language?: string;
    autoSend?: boolean;
    dwellThresholdMs?: number;
    alignWindowMs?: [number, number];
    maxDurationMs?: number;
    maxMarks?: number;
    maxPointsPerMark?: number;
    snapshotMode?: SnapshotMode;
    redactSelectors?: string[];
    captureDom?: CaptureDomFn;
    contextOptions?: ContextOptions;
    existingSelection?: () => ExistingSelectionEntry[];
    viewport?: () => {
        width: number;
        height: number;
    };
    now?: () => number;
    startMic?: (onChunk: (pcm: Float32Array, offsetMs: number) => void) => Promise<MicCapture>;
    onSend?: (payload: NarrationSendPayload) => Promise<void> | void;
}
interface NarrationController {
    getState(): NarrationState;
    subscribe(listener: (state: NarrationState) => void): () => void;
    start(): Promise<void>;
    stop(): Promise<void>;
    toggle(): Promise<void>;
    setInputMode(mode: NarrationInputMode): void;
    toggleInputMode(): void;
    movePointer(clientX: number, clientY: number): void;
    recordSelectionChange(prev: Element[], next: Element[]): void;
    addStroke(normalizedPoints: Point[], startMs?: number, endMs?: number): DciInkMark | null;
    undoMark(): void;
    clearMarks(): void;
    setDraft(text: string): void;
    removeRef(ref: string): void;
    send(): Promise<boolean>;
    continueRecording(): Promise<void>;
    cancel(): void;
    destroy(): void;
}
/**
 * Framework-agnostic multimodal narration state machine. Orchestrates STT loading,
 * microphone capture, pointer dwells, ink marks, alignment, redacted snapshots, and review.
 */
declare function createNarrationController(options: NarrationControllerOptions): NarrationController;

interface NarrationOverlayOptions {
    /** Hotkey to toggle narration. Default `Alt+Shift+V`. */
    toggleKey?: string;
    /** Key to toggle Point/Draw mode while recording. Default `'d'`. */
    drawKey?: string;
    /** Modifier key for transient drawing in Point mode. Default `false` (disabled). */
    drawModifier?: 'shift' | 'ctrl' | 'meta' | false;
}
interface NarrationOverlay {
    readonly host: HTMLElement;
    destroy(): void;
}
/**
 * Mount the Shadow DOM ink canvas and floating narration bar (no `innerHTML`).
 * Wires keyboard shortcuts (`Alt+Shift+V`, `D`, `Ctrl/Cmd+Z`, `Esc`) and `aria-live`.
 */
declare function mountNarrationOverlay(controller: NarrationController, options?: NarrationOverlayOptions): NarrationOverlay;

/**
 * Multimodal narration engine for DCI: coordinate simplification, freehand ink
 * stroke classification, geometric hit-testing, pointer dwell tracking, node
 * reference deduplication, and asymmetric temporal alignment.
 *
 * @packageDocumentation
 * @module @samirdamle/dci-narrate
 */
/** Package version. */
declare const VERSION: string;

export { type AlignTimelineInput, type CaptureDomFn, type CaptureDomOptions, type CaptureSnapshotOptions, type CollectRedactOptions, DEFAULT_MAX_DURATION_MS, DURATION_WARNING_LEAD_MS, type DomCaptureResult, type DurationGuard, type DurationGuardOptions, type DwellTracker, type DwellTrackerOptions, type ExistingSelectionEntry, type FakeSttAdapter, type FakeSttAdapterOptions, type FakeSttStats, type FetchAndCacheOptions, type HitTestMarkOptions, type HitTestMarkResult, type MicCapture, type ModelCache, type NarrationController, type NarrationControllerOptions, type NarrationInputMode, type NarrationOverlay, type NarrationOverlayOptions, type NarrationSendPayload, type NarrationState, type NarrationStatus, type NodeRefSnapshot, type NodeRefTable, type NodeRefTableOptions, type Point, type SimplifyOptions, type SnapshotMode, type SpeechRecognitionLike, type SttAdapter, type SttContextHint, type SttLoadOptions, type SttLoadProgress, type SttStartOptions, type SttTranscriptChunk, type SttWord, TARGET_SAMPLE_RATE, TINYASR_DEFAULT_MODEL, TINYASR_DEFAULT_MODEL_BASE_URL, TINYASR_DEFAULT_VAD, TINYASR_DEFAULT_WASM_BASE_URL, type TinyAsrAdapterOptions, type TinyAsrEvent, type TinyAsrEventAccumulator, type TinyAsrRawWord, type TinyAsrWorkerLike, VERSION, type WebSpeechAdapterOptions, type WireframeInput, type WireframeNode, alignTimeline, arrowEndpoints, buildWireframeSvg, captureKeyframeSnapshot, classifyStroke, clearPcmBuffer, collectRedactRects, computeBbox, createDefaultModelCache, createDurationGuard, createDwellTracker, createFakeSttAdapter, createMemoryCache, createNarrationController, createNodeRefTable, createTinyAsrAdapter, createTinyAsrEventAccumulator, createWebSpeechAdapter, downsampleTo16k, fetchAndCacheModel, hitTestMark, hitTestPoint, isPrivateOrInside, mountNarrationOverlay, normalizePoint, rdpSimplify, simplifyStroke, startMicCapture };
