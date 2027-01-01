import { DEFAULT_ATTRIBUTE, type ContextOptions } from '@samirdamle/dci-core';
import type {
  DciContextNode,
  DciInkMark,
  DciKeyframeSnapshot,
  DciNarration,
  DciNarrationNodeRef,
  DciNarrationWord,
} from '@samirdamle/dci-protocol';
import { alignTimeline } from './align';
import { classifyStroke } from './classify';
import { createDwellTracker, type DwellTracker } from './dwell';
import { hitTestMark, hitTestPoint } from './hit-test';
import { createNodeRefTable, type ExistingSelectionEntry, type NodeRefTable } from './refs';
import { computeBbox, simplifyStroke, type Point } from './simplify';
import { captureKeyframeSnapshot, type CaptureDomFn, type SnapshotMode } from './snapshot';
import {
  createDurationGuard,
  DEFAULT_MAX_DURATION_MS,
  startMicCapture,
  type MicCapture,
} from './stt/audio';
import type { SttAdapter, SttLoadProgress } from './stt/types';

export type NarrationStatus =
  'idle' | 'loading-model' | 'recording' | 'transcribing' | 'review' | 'sending' | 'error';

export type NarrationInputMode = 'point' | 'draw';

export interface NarrationSendPayload {
  prompt: string;
  context: DciContextNode[];
  narration: DciNarration;
}

export interface NarrationState {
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

export interface NarrationControllerOptions {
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
  viewport?: () => { width: number; height: number };
  now?: () => number;
  startMic?: (onChunk: (pcm: Float32Array, offsetMs: number) => void) => Promise<MicCapture>;
  onSend?: (payload: NarrationSendPayload) => Promise<void> | void;
}

export interface NarrationController {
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

const INITIAL: NarrationState = {
  status: 'idle',
  inputMode: 'point',
  loadProgress: null,
  draft: '',
  words: [],
  nodes: [],
  context: [],
  marks: [],
  snapshot: null,
  warningRemainingMs: null,
  error: null,
  announcement: '',
};

/**
 * Framework-agnostic multimodal narration state machine. Orchestrates STT loading,
 * microphone capture, pointer dwells, ink marks, alignment, redacted snapshots, and review.
 */
export function createNarrationController(
  options: NarrationControllerOptions,
): NarrationController {
  const attribute = options.attribute ?? DEFAULT_ATTRIBUTE;
  const root = options.root ?? document.body;
  const language = options.language ?? 'en';
  const alignWindowMs = options.alignWindowMs ?? [800, 300];
  const maxMarks = options.maxMarks ?? 32;
  const maxPointsPerMark = options.maxPointsPerMark ?? 128;
  const getViewport =
    options.viewport ?? (() => ({ width: window.innerWidth, height: window.innerHeight }));
  const now = options.now ?? (() => performance.now());
  const startMic = options.startMic ?? startMicCapture;

  let state: NarrationState = INITIAL;
  const listeners = new Set<(s: NarrationState) => void>();
  let mic: MicCapture | null = null;
  let refTable: NodeRefTable = createNodeRefTable({
    ...(options.contextOptions ? { contextOptions: options.contextOptions } : {}),
  });
  let dwell: DwellTracker | null = null;
  let sessionStartMs = 0;
  let lastDurationMs = 0;
  let nextMarkId = 1;
  let modelLoaded = false;
  let marks: DciInkMark[] = [];
  let removedRefs = new Set<string>();

  const guard = createDurationGuard({
    maxDurationMs: options.maxDurationMs ?? DEFAULT_MAX_DURATION_MS,
    onWarning: (remainingMs) =>
      set({ warningRemainingMs: remainingMs, announcement: '15 seconds left' }),
    onLimit: () => void stop(),
  });

  function set(patch: Partial<NarrationState>) {
    state = { ...state, ...patch };
    for (const fn of [...listeners]) fn(state);
  }

  function elapsedMs(): number {
    return Math.max(0, Math.round(now() - sessionStartMs));
  }

  function resetSessionData() {
    marks = [];
    removedRefs = new Set();
    nextMarkId = 1;
    refTable.reset();
    dwell?.reset();
    lastDurationMs = 0;
  }

  function stopMicAndTimers() {
    guard.stop();
    mic?.stop();
    mic = null;
    dwell?.flush();
  }

  function syncSnapshot() {
    const { context, nodes } = refTable.snapshot();
    set({
      context,
      nodes: nodes.filter((n) => !removedRefs.has(n.ref)),
      marks: marks.slice(),
    });
  }

  async function start() {
    if (state.status === 'recording' || state.status === 'loading-model') return;
    if (state.status !== 'review') resetSessionData();
    refTable = createNodeRefTable({
      ...(options.contextOptions ? { contextOptions: options.contextOptions } : {}),
      ...(options.existingSelection ? { existingSelection: options.existingSelection() } : {}),
    });
    dwell?.destroy();
    dwell = createDwellTracker({
      ...(options.dwellThresholdMs !== undefined ? { thresholdMs: options.dwellThresholdMs } : {}),
      now: elapsedMs,
      resolveElement: (x, y) =>
        hitTestPoint(x, y, {
          root,
          attribute,
          fallback: options.contextOptions?.fallback ?? true,
        }),
      resolveRef: (el) => refTable.register(el),
    });

    try {
      if (!modelLoaded) {
        set({ status: 'loading-model', error: null, announcement: 'Loading speech model' });
        await options.stt.load({ onProgress: (p) => set({ loadProgress: p }) });
        modelLoaded = true;
      }
      sessionStartMs = now();
      await options.stt.startStream({
        language,
        sampleRate: 16_000,
        onPartial: (chunk) => set({ draft: chunk.text }),
      });
      mic = await startMic((pcm, offsetMs) => options.stt.pushPcm(pcm, offsetMs));
      guard.start();
      set({
        status: 'recording',
        inputMode: 'point',
        warningRemainingMs: null,
        error: null,
        announcement: 'Recording',
      });
    } catch (err) {
      stopMicAndTimers();
      options.stt.abort();
      set({
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
        announcement: 'Narration failed to start',
      });
    }
  }

  async function stop() {
    if (state.status !== 'recording') return;
    lastDurationMs = elapsedMs();
    stopMicAndTimers();
    set({ status: 'transcribing', announcement: 'Transcribing' });

    try {
      const chunk = await options.stt.finishStream();
      const pointer = dwell?.getEvents() ?? [];
      const aligned = alignTimeline({
        words: chunk.words,
        pointer,
        marks,
        windowMs: alignWindowMs,
      });
      const { context, nodes } = refTable.snapshot();
      const wireframeNodes = nodes.map((n) => ({
        ref: n.ref,
        ...(context[n.contextIndex]?.label ? { label: context[n.contextIndex]!.label } : {}),
        ...(n.rect ? { rect: n.rect } : {}),
      }));
      const snapshot = await captureKeyframeSnapshot({
        root,
        attribute,
        ...(options.redactSelectors ? { redactSelectors: options.redactSelectors } : {}),
        ...(options.snapshotMode ? { mode: options.snapshotMode } : {}),
        ...(options.captureDom ? { captureDom: options.captureDom } : {}),
        timeMs: lastDurationMs,
        viewport: getViewport(),
        nodes: wireframeNodes,
        marks,
      });
      set({
        status: 'review',
        draft: chunk.text,
        words: aligned,
        nodes,
        context,
        marks: marks.slice(),
        snapshot,
        warningRemainingMs: null,
        announcement: 'Ready to review',
      });
      if (options.autoSend && chunk.text.trim()) {
        await send();
      }
    } catch (err) {
      set({
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
        announcement: 'Transcription failed',
      });
    }
  }

  async function toggle() {
    if (state.status === 'recording') await stop();
    else await start();
  }

  function addStroke(
    normalizedPoints: Point[],
    startMs = elapsedMs(),
    endMs = elapsedMs(),
  ): DciInkMark | null {
    if (marks.length >= maxMarks || normalizedPoints.length < 2) return null;
    const points = simplifyStroke(normalizedPoints, { maxPoints: maxPointsPerMark });
    const kind = classifyStroke(points);
    const bbox = computeBbox(points);
    const hit = hitTestMark(
      { kind, points },
      {
        root,
        attribute,
        viewport: getViewport(),
      },
    );

    const mark: DciInkMark = {
      id: `m${nextMarkId++}`,
      kind,
      startMs,
      endMs: Math.max(startMs, endMs),
      points,
      bbox,
    };
    if (kind === 'arrow') {
      const fromRef = hit.fromElement ? refTable.register(hit.fromElement) : null;
      const toRef = hit.toElement ? refTable.register(hit.toElement) : null;
      if (fromRef) mark.fromRef = fromRef;
      if (toRef) mark.toRef = toRef;
    } else {
      const refs = hit.elements
        .map((el) => refTable.register(el))
        .filter((r): r is string => Boolean(r));
      if (refs.length) mark.refs = refs;
    }
    marks.push(mark);
    syncSnapshot();
    return mark;
  }

  async function send(): Promise<boolean> {
    if (state.status !== 'review') return false;
    const prompt = state.draft.trim();
    if (!prompt) return false;
    set({ status: 'sending', announcement: 'Sending narration' });
    const { context, nodes } = refTable.snapshot();
    const keptNodes = nodes.filter((n) => !removedRefs.has(n.ref));
    const narration: DciNarration = {
      version: 1,
      durationMs: lastDurationMs,
      language,
      sttProvider: options.stt.id,
      alignWindowMs,
      nodes: keptNodes,
      words: state.words,
      pointer: dwell?.getEvents() ?? [],
      marks: marks.slice(),
      ...(state.snapshot ? { snapshots: [state.snapshot] } : {}),
    };
    try {
      await options.onSend?.({ prompt, context, narration });
      resetSessionData();
      set({ ...INITIAL, announcement: 'Narration sent' });
      return true;
    } catch (err) {
      set({
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
        announcement: 'Failed to send narration',
      });
      return false;
    }
  }

  function cancel() {
    stopMicAndTimers();
    options.stt.abort();
    resetSessionData();
    set({ ...INITIAL, announcement: 'Narration cancelled' });
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start,
    stop,
    toggle,
    setInputMode: (inputMode) => set({ inputMode }),
    toggleInputMode: () => set({ inputMode: state.inputMode === 'point' ? 'draw' : 'point' }),
    movePointer: (x, y) => {
      if (state.status === 'recording') dwell?.move(x, y);
    },
    recordSelectionChange: (prev, next) => {
      if (state.status === 'recording') dwell?.recordSelectionChange(prev, next, elapsedMs());
    },
    addStroke,
    undoMark() {
      if (!marks.length) return;
      marks.pop();
      syncSnapshot();
    },
    clearMarks() {
      if (!marks.length) return;
      marks = [];
      syncSnapshot();
    },
    setDraft: (draft) => set({ draft }),
    removeRef(ref) {
      removedRefs.add(ref);
      syncSnapshot();
    },
    send,
    continueRecording: () => start(),
    cancel,
    destroy() {
      stopMicAndTimers();
      options.stt.dispose();
      dwell?.destroy();
      listeners.clear();
    },
  };
}
