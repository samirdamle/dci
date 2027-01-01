import * as react from 'react';
import { DciNarrationWord, DciNarrationNodeRef, DciContextNode, DciInkMark, DciKeyframeSnapshot } from '@samirdamle/dci-protocol';

/** A 2D coordinate tuple `[x, y]`. */
type Point = [number, number];

interface SttLoadProgress {
    phase: 'downloading' | 'caching' | 'initializing' | 'ready';
    loadedBytes?: number;
    totalBytes?: number;
}

type NarrationStatus = 'idle' | 'loading-model' | 'recording' | 'transcribing' | 'review' | 'sending' | 'error';
type NarrationInputMode = 'point' | 'draw';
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

/** Subscribe a React component to a `NarrationController`. */
declare function useNarration(controller: NarrationController): [NarrationState, NarrationController];
interface DciNarrationBarProps {
    controller: NarrationController;
    className?: string;
}
/** Accessible React narration bar wrapping a `NarrationController`. */
declare function DciNarrationBar({ controller, className }: DciNarrationBarProps): react.JSX.Element;

export { DciNarrationBar, type DciNarrationBarProps, useNarration };
