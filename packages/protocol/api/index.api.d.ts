/** Wire-protocol major version. Requests carry it as `v`. */
declare const PROTOCOL_VERSION = 1;
/** Compact reference to an ancestor, root first. */
interface DciAncestor {
    id?: string;
    type?: string;
    label?: string;
    data?: Record<string, unknown>;
    /** Set (alone) when the ancestor is private: nothing else about it is sent. */
    private?: true;
}
/** What DCI captures about an element that has no `data-dci`. */
interface DciFallbackInfo {
    tagName: string;
    /** Whitespace-collapsed, truncated `innerText`. */
    text?: string;
    ariaLabel?: string;
    alt?: string;
    title?: string;
    href?: string;
    /** Form field value. Never read from password inputs. */
    value?: string;
    /** Short CSS path, e.g. `main > table.invoices > tbody > tr:nth-child(3)`. */
    path: string;
}
/** One end of a serialized text range: the CSS path of the endpoint's container element plus the character offset within that container's collapsed-whitespace text. */
interface DciTextEndpoint {
    path: string;
    offset: number;
}
/** The selected text carried by a `source: 'text'` context node. */
interface DciTextInfo {
    /** The selected text, whitespace-collapsed, capped at `maxTextSelectionLength`. */
    excerpt: string;
    /** `true` when the selection was longer than the cap. */
    truncated: boolean;
    /** Serialized range endpoints (transport detail for the client's highlight). */
    start: DciTextEndpoint;
    end: DciTextEndpoint;
}
/** A selected node as sent to the backend. */
interface DciContextNode {
    id?: string;
    type?: string;
    label?: string;
    /**
     * The node's short name in the current selection (`"A"`, `"B"`… or `"1"`,
     * `"2"`…), shown on its badge and chip. The user can refer to it in the prompt:
     * "Compare A and B". Absent when markers are off.
     */
    marker?: string;
    /** Parsed `data-dci` payload with reserved keys removed (empty for fallback nodes). */
    data: Record<string, unknown>;
    ancestors?: DciAncestor[];
    source: 'annotated' | 'fallback' | 'text';
    /** Present only when `source` is `'fallback'`. */
    fallback?: DciFallbackInfo;
    /** Present only when `source` is `'text'`. */
    text?: DciTextInfo;
}
/** Reference linking timeline events to an entry in `DciRequest.context`. */
interface DciNarrationNodeRef {
    /** Short key referenced by timeline events (reuses `marker` such as `"A"`, or `"n1"`). */
    ref: string;
    /** Index into `DciRequest.context` for the full `DciContextNode` payload. */
    contextIndex: number;
    /** Optional bounding box in viewport CSS pixels at capture time (`[x, y, w, h]`). */
    rect?: [number, number, number, number];
}
/** A word transcribed during a narration with monotonic offsets in milliseconds. */
interface DciNarrationWord {
    text: string;
    startMs: number;
    endMs: number;
    /** Optional confidence score in `[0, 1]` when supplied by the STT adapter. */
    confidence?: number;
    /** Node references active within the alignment window. */
    refs?: string[];
    /** Ink mark IDs drawn or active within the alignment window. */
    markIds?: string[];
}
type DciInkKind = 'circle' | 'lasso' | 'arrow' | 'line' | 'underline' | 'freehand';
/** A simplified, auto-classified freehand ink mark drawn on the narration overlay. */
interface DciInkMark {
    id: string;
    kind: DciInkKind;
    startMs: number;
    endMs: number;
    /** Normalized viewport coordinates `[x, y]` in `[0, 1]`. */
    points: Array<[number, number]>;
    /** Bounding box in normalized viewport coordinates `[x, y, w, h]`. */
    bbox: [number, number, number, number];
    /** Target node references hit by this mark (for `circle`, `lasso`, `line`, `underline`). */
    refs?: string[];
    /** Arrow start target when `kind === 'arrow'`. */
    fromRef?: string;
    /** Arrow end target when `kind === 'arrow'`. */
    toRef?: string;
}
/** A pointer dwell or selection event recorded during narration. */
interface DciNarrationPointerEvent {
    kind: 'dwell' | 'select' | 'deselect';
    timeMs: number;
    endMs?: number;
    ref: string;
}
/** An optional redacted viewport image with composited ink marks. */
interface DciKeyframeSnapshot {
    id: string;
    timeMs: number;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml';
    /** Base64-encoded image bytes (without data URL prefix), redacted before encoding. */
    data: string;
    width: number;
    height: number;
    source: 'dom' | 'wireframe';
    /** Number of private or password regions masked in this snapshot. */
    redactedCount: number;
}
/** Synchronized speech, pointer, selection, and ink timeline for one turn. */
interface DciNarration {
    version: 1;
    durationMs: number;
    language: string;
    /** Provider identifier, e.g. `'tinyasr-wasm'`, `'web-speech'`, or custom adapter id. */
    sttProvider: string;
    /** Alignment window used on the client (`[lookbackMs, lookaheadMs]`). */
    alignWindowMs: [number, number];
    nodes: DciNarrationNodeRef[];
    words: DciNarrationWord[];
    pointer: DciNarrationPointerEvent[];
    marks: DciInkMark[];
    /** Present only when ink marks exist or the app enables vision snapshots. */
    snapshots?: DciKeyframeSnapshot[];
}
/** Body of `POST {endpoint}`. */
interface DciRequest {
    /** Protocol version (`PROTOCOL_VERSION`). */
    v: number;
    sessionId: string;
    prompt: string;
    /** Suggested-action id, when the user clicked one. */
    action?: string;
    context: DciContextNode[];
    page: {
        url: string;
        title: string;
    };
    /** Optional multimodal narration timeline (additive within protocol v1). */
    narration?: DciNarration;
}
interface TextDeltaEvent {
    type: 'text-delta';
    text: string;
}
interface ToolStartEvent {
    type: 'tool-start';
    id: string;
    name: string;
    label?: string;
}
interface ToolEndEvent {
    type: 'tool-end';
    id: string;
    ok: boolean;
    label?: string;
}
/** The agent asks the page to do something (write-back). */
interface ClientActionEvent {
    type: 'client-action';
    name: string;
    args: Record<string, unknown>;
}
interface ErrorEvent {
    type: 'error';
    message: string;
    code?: string;
}
interface DoneEvent {
    type: 'done';
}
/** App-specific events (`x-…`), passed through to listeners untouched. */
interface CustomEvent {
    type: `x-${string}`;
    [key: string]: unknown;
}
/** Everything a DCI endpoint can stream back. */
type DciEvent = TextDeltaEvent | ToolStartEvent | ToolEndEvent | ClientActionEvent | ErrorEvent | DoneEvent | CustomEvent;
type DciEventType = DciEvent['type'];
/** Standard error codes. Others may be used by backends. */
declare const ERROR_CODES: {
    readonly unsupportedVersion: "unsupported_version";
    readonly badRequest: "bad_request";
    readonly network: "network";
    readonly handler: "handler_error";
};

type ValidationResult<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    issues: string[];
};
/**
 * Check a parsed request body. Unknown extra fields are allowed (additive
 * changes within a version); the version itself is checked by the caller.
 */
declare function validateRequest(x: unknown): ValidationResult<DciRequest>;
declare const isDciRequest: (x: unknown) => x is DciRequest;
/** Whether a request's major version is one this code understands. */
declare const isSupportedVersion: (v: number) => boolean;
/**
 * Build a typed event from a type and a payload, or `null` when the type is
 * unknown or the payload doesn't match (forward compatibility: skip it).
 */
declare function toEvent(type: string, data: unknown): DciEvent | null;

/** Serialize one event as an SSE message: `event: <type>\ndata: <json>\n\n`. */
declare function encodeEvent(event: DciEvent): string;
/** An SSE comment line, used as a keep-alive ping. */
declare const encodeComment: (text?: string) => string;
interface SSEDecoder {
    /** Feed bytes or text; returns the events completed by this chunk. */
    push(chunk: Uint8Array | string): DciEvent[];
    /** Finish the stream; returns any event completed by the end of input. */
    end(): DciEvent[];
}
/**
 * Incremental SSE decoder. Chunks may split anywhere, including inside a
 * multi-byte UTF-8 character or between `\r` and `\n`. Handles CR, LF and
 * CRLF line endings, comment lines, multi-line `data:` and keep-alive pings.
 * Unknown or malformed events are skipped.
 */
declare function createSSEDecoder(): SSEDecoder;
/** Decode a byte stream (e.g. `response.body`) into DCI events. */
declare function decodeSSEStream(stream: ReadableStream<Uint8Array>): AsyncGenerator<DciEvent, void, undefined>;

/**
 * The DCI wire protocol: request and event types, validation, and the SSE encoder and
 * streaming decoder. No dependencies.
 *
 * @packageDocumentation
 * @module @samirdamle/dci-protocol
 */
/** Package version. */
declare const VERSION: string;

export { type ClientActionEvent, type CustomEvent, type DciAncestor, type DciContextNode, type DciEvent, type DciEventType, type DciFallbackInfo, type DciInkKind, type DciInkMark, type DciKeyframeSnapshot, type DciNarration, type DciNarrationNodeRef, type DciNarrationPointerEvent, type DciNarrationWord, type DciRequest, type DciTextEndpoint, type DciTextInfo, type DoneEvent, ERROR_CODES, type ErrorEvent, PROTOCOL_VERSION, type SSEDecoder, type TextDeltaEvent, type ToolEndEvent, type ToolStartEvent, VERSION, type ValidationResult, createSSEDecoder, decodeSSEStream, encodeComment, encodeEvent, isDciRequest, isSupportedVersion, toEvent, validateRequest };
