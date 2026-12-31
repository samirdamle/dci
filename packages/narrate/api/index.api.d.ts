import { DciInkKind, DciContextNode, DciNarrationNodeRef, DciNarrationPointerEvent, DciNarrationWord, DciInkMark } from '@samirdamle/dci-protocol';
import { ContextOptions } from '@samirdamle/dci-core';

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

export { type AlignTimelineInput, type DwellTracker, type DwellTrackerOptions, type ExistingSelectionEntry, type HitTestMarkOptions, type HitTestMarkResult, type NodeRefSnapshot, type NodeRefTable, type NodeRefTableOptions, type Point, type SimplifyOptions, VERSION, alignTimeline, arrowEndpoints, classifyStroke, computeBbox, createDwellTracker, createNodeRefTable, hitTestMark, hitTestPoint, isPrivateOrInside, normalizePoint, rdpSimplify, simplifyStroke };
