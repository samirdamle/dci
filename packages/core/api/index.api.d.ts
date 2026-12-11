import { DciContextNode, DciTextEndpoint, DciRequest, DciEvent } from '@samirdamle/dci-protocol';
export { DciAncestor, DciContextNode, DciEvent, DciFallbackInfo, DciRequest, DciTextEndpoint, DciTextInfo } from '@samirdamle/dci-protocol';

type Warn = (message: string) => void;

/** Default attribute that marks an element as DCI context. */
declare const DEFAULT_ATTRIBUTE = "data-dci";
/** Normalized `data-dci` payload. */
interface ParsedDci {
    id?: string;
    type?: string;
    label?: string;
    /** `true` when the node must never be selected or sent. */
    private: boolean;
    /** Every non-reserved key, passed through to the backend as-is. */
    data: Record<string, unknown>;
}
/**
 * Annotates an element that has no DCI attribute, without touching the DOM:
 * return what its `data-dci` value would be (an object, or an id string), or
 * `null` when it isn't a DCI node. Called often (hover, window select), so
 * return `null` fast for elements that don't qualify.
 */
type InferAnnotation = (el: Element) => Record<string, unknown> | string | null | undefined;
/** Where annotations come from: the attribute, then the optional `infer`. */
interface AnnotationSource {
    /** Attribute name to read. Defaults to `data-dci`. */
    attribute?: string;
    /** Annotations for elements without the attribute. Real attributes always win. */
    infer?: InferAnnotation;
}
interface ParseOptions extends AnnotationSource {
    /** Receives parse warnings. Defaults to a dev-mode `console.warn`. */
    warn?: Warn;
}
/**
 * Parse a raw `data-dci` value.
 *
 * - `null` (attribute absent) → `null`
 * - `""` → an anonymous node
 * - A JSON object (`{...}`) → reserved keys split out, the rest in `data`
 * - Anything else → short form, the string is the `id`
 *
 * Values that look like JSON (`{` or `[`) but aren't a valid object fall back
 * to the short form and report through `warn`.
 */
declare function parseDciAttribute(value: string | null, warn?: Warn): ParsedDci | null;
/**
 * Read and parse an element's DCI attribute. Results are cached per element
 * and reused until the raw attribute value (or attribute name) changes.
 * Parse warnings are reported at most once per element.
 */
declare function readDci(el: Element, options?: ParseOptions): ParsedDci | null;
/**
 * Forget cached inferred annotations, so the next read runs `infer` again.
 * Called at the start of each gesture and before each send: inferred data
 * (e.g. a row's cell text) stays fresh without re-inferring on every frame.
 */
declare function refreshInferred(): void;
/** Whether `el` carries the DCI attribute. */
declare const isDciElement: (el: Element, attribute?: string) => boolean;

interface TreeOptions {
    /** Attribute that marks DCI nodes. Defaults to `data-dci`. */
    attribute?: string;
    /** Annotations for elements without the attribute (see `DciConfig.infer`). */
    infer?: InferAnnotation;
    /** Scope root; nodes outside it are ignored. Defaults to `document.body`. */
    root?: Element;
}
/**
 * Queries over the DCI tree: the live DOM reduced to annotated elements.
 * Nothing is cached, so the host app can re-render freely.
 *
 * `private` nodes are transparent for navigation (never returned, their
 * annotated descendants belong to the nearest non-private ancestor) but are
 * kept in `pathTo`, so context extraction can mark them.
 */
interface DciTree {
    /** Closest navigable ancestor-or-self of `el`, or `null`. */
    nearestNode(el: Element): Element | null;
    /** Nearest navigable ancestor of `node`, excluding `node` itself. */
    parentNode(node: Element): Element | null;
    /** Direct DCI children of `node`, in document order. */
    childNodes(node: Element): Element[];
    firstChildNode(node: Element): Element | null;
    /** Other DCI children of the same parent (top-level nodes when there is no parent). */
    siblingNodes(node: Element): Element[];
    prevSibling(node: Element): Element | null;
    nextSibling(node: Element): Element | null;
    /** Siblings sharing `node`'s `type`, including `node`. */
    sameTypeSiblings(node: Element): Element[];
    /** Annotated chain from the root down to `node` (inclusive), private nodes included. */
    pathTo(node: Element): Element[];
}
declare function createDciTree(options?: TreeOptions): DciTree;

interface ContextOptions extends TreeOptions {
    /** Include the ancestor chain. Default `true`. */
    includeAncestors?: boolean;
    /** `'compact'` sends id/type/label only; `'full'` adds `data`. Default `'compact'`. */
    ancestorData?: 'compact' | 'full';
    /** Capture unannotated elements. Default `true`. */
    fallback?: boolean;
    /** Max fallback text length before truncation. Default `500`. */
    maxTextLength?: number;
}
/** Collapse whitespace and cap at `max` characters, marking truncation with `…`. */
declare function truncateText(text: string, max: number): string;
/** Short, human-readable CSS path from `el` up to `root` (exclusive), an `#id`, or 5 levels. */
declare function cssPath(el: Element, root?: Element): string;
/**
 * Build the payload for one element: annotated nodes use their `data-dci`,
 * unannotated ones get a fallback description (when enabled). Returns `null`
 * for private nodes, for unannotated elements inside a private node, and
 * for unannotated elements when `fallback` is off.
 * Output is deterministic for a given DOM.
 */
declare function toContextNode(el: Element, options?: ContextOptions): DciContextNode | null;

/**
 * How selected nodes are named in badges, chips and requests:
 * `'letters'` (A, B … Z, AA, AB …), `'numbers'` (1, 2, 3 …), or a function
 * from the 0-based selection index to a short label (e.g. `(i) => `R${i + 1}``).
 */
type MarkerSeries = 'letters' | 'numbers' | ((index: number) => string);
/** A, B … Z, AA, AB … for 0, 1 … 25, 26, 27 … */
declare function letterMarker(index: number): string;
/** The marker for the `index`-th selected node (0-based). */
declare function formatMarker(index: number, series: MarkerSeries): string;

/** Options for capturing and (de)serializing text ranges. */
interface TextSelectionOptions extends ContextOptions {
    /** Characters of selected text sent per item. Default `2000`. */
    maxTextSelectionLength?: number;
}
/** A text range reduced to its endpoints plus the text it covered. */
interface SerializedTextRange {
    /** Serialized start endpoint. */
    start: DciTextEndpoint;
    /** Serialized end endpoint. */
    end: DciTextEndpoint;
    /**
     * The selected text, whitespace-collapsed, at full length (not capped at
     * `maxTextSelectionLength`): deserialization compares the resolved text
     * against this, so a capped excerpt could never match.
     */
    excerpt: string;
    /**
     * When `true`, `excerpt` is a capped prefix of the selected text (as
     * stored on a `DciContextNode`'s `text` object), and deserialization
     * matches when the resolved text merely starts with it. `serializeRange`
     * always sets this to `false`.
     */
    truncated?: boolean;
}
/** One captured text selection, as held by the selection store. */
interface TextSelectionItem {
    kind: 'text';
    /** The node as sent to the backend (marker assigned by the store). */
    node: DciContextNode;
    /** The live range (the highlight covers its full extent). */
    range: Range;
    /** Stable identity: `textNodeKey(node)`. */
    key: string;
}
/**
 * Serialize a range to its endpoints plus the full collapsed text it covers.
 * Returns `null` when either endpoint cannot be serialized.
 */
declare function serializeRange(range: Range, options?: TextSelectionOptions): SerializedTextRange | null;
/**
 * Resolve a short CSS path (as produced by `cssPath`) to an element within
 * `root`. An empty path is the root itself. Returns `null` when nothing
 * under `root` matches.
 */
declare function resolveCssPath(path: string, root?: Element): Element | null;
/**
 * Rebuild a range from `serializeRange` output. Returns `null` when either
 * endpoint cannot be resolved, or when the resolved text does not match the
 * stored excerpt (after collapsing whitespace) — a range that resolves to a
 * nearby but different span must never be sent as if it were exact. A
 * `DciTextInfo` (whose excerpt is capped at `maxTextSelectionLength`) is
 * accepted as the serialized form: when its `truncated` flag is set, the
 * resolved text only needs to start with the excerpt, since the full text
 * was never stored.
 */
declare function deserializeRange(serialized: SerializedTextRange, root?: Element): Range | null;
/**
 * Check whether a range may be captured (spec §4.1, §10.1). Returns `null`
 * when the range is valid, otherwise the reason it was refused — the private
 * reason is worded for showing to the user.
 */
declare function validateTextRange(range: Range, options?: TextSelectionOptions): string | null;
/**
 * Capture a range as a text context node (`source: 'text'`), or `null` when
 * the range is not valid (see `validateTextRange`). The excerpt is capped at
 * `maxTextSelectionLength` (default `2000`); the stored range itself is the
 * full range, so the highlight covers all of it. Ancestors are the annotated
 * ancestors of the range's common ancestor container, root first.
 */
declare function captureTextRange(range: Range, options?: TextSelectionOptions): DciContextNode | null;
/**
 * Node identity for de-duplication: `text:<start.path>@<start.offset>-<end.path>@<end.offset>`.
 * A node with no `text` object has no range identity.
 */
declare function textNodeKey(node: DciContextNode): string;
/** Wrap a captured node and its live range as a selection-store item. */
declare function toTextSelectionItem(node: DciContextNode, range: Range): TextSelectionItem;

interface SelectionOptions extends ContextOptions {
    /** Maximum number of selected nodes. Default `50`. */
    maxSelection?: number;
    /** Marker series for selected nodes, or `false` for none. Default `'letters'`. */
    markers?: MarkerSeries | false;
}
interface SelectionChange {
    /** The full selection, in selection order. */
    elements: Element[];
    /** The selected text items, in selection order. */
    textItems: TextSelectionItem[];
    added: Element[];
    removed: Element[];
    /** Text items added since the previous event, in selection order. */
    addedText: TextSelectionItem[];
    /** Text items removed since the previous event, in selection order. */
    removedText: TextSelectionItem[];
    primary: Element | null;
}
interface SelectionLimit {
    /** How many elements were rejected since the last event. */
    dropped: number;
    max: number;
}
interface SelectionEvents {
    selectionchange: SelectionChange;
    selectionlimit: SelectionLimit;
}
type Listener$1<T> = (event: T) => void;
/** One item of the unified selection: an element, or a captured text range. */
type SelectionItem = Element | TextSelectionItem;
/** Whether a selection item is a text item. */
declare const isTextItem: (item: SelectionItem) => item is TextSelectionItem;
interface SelectionStore {
    /** Selected elements, in selection order. */
    get(): Element[];
    /** Selected text items, in selection order. */
    textItems(): TextSelectionItem[];
    /** Every selected item (elements and text), in selection order. */
    items(): SelectionItem[];
    /** Replace the selection (elements and text). */
    set(els: Iterable<Element>): void;
    /** Append, skipping elements already selected. */
    add(els: Iterable<Element> | Element): void;
    remove(els: Iterable<Element> | Element): void;
    /** Add `el` if absent, otherwise remove it. */
    toggle(el: Element): void;
    /**
     * Append a captured text item, skipping an identical range. Returns `false`
     * when the range is already selected or the selection is full (the latter
     * fires `selectionlimit`, as for elements).
     */
    addText(item: TextSelectionItem): boolean;
    /** Remove a text item, matched by its range key. */
    removeText(item: TextSelectionItem): void;
    /** Whether a text item with the same range key is selected. */
    hasText(item: TextSelectionItem): boolean;
    clear(): void;
    has(el: Element): boolean;
    /** Last-interacted node (breadcrumb, keyboard navigation), or `null`. */
    primary(): Element | null;
    /**
     * The node's marker (`"A"`, `"B"`…): assigned in selection order, kept while
     * the node stays selected, restarted when the selection is replaced or
     * cleared. `null` when not selected or markers are off.
     */
    marker(el: Element): string | null;
    /** A text item's marker, assigned in the same order as element markers. */
    markerForText(item: TextSelectionItem): string | null;
    /** Make an already-selected element the primary node. */
    setPrimary(el: Element): void;
    /** Listen for `selectionchange`; returns an unsubscribe function. */
    subscribe(fn: Listener$1<SelectionChange>): () => void;
    on<K extends keyof SelectionEvents>(type: K, fn: Listener$1<SelectionEvents[K]>): () => void;
    /** The selection as backend payloads (private/unsupported nodes dropped). */
    toContext(): DciContextNode[];
    /** Stop observing the DOM and drop all listeners. */
    destroy(): void;
}
/**
 * Framework-agnostic selection store. State updates synchronously; change
 * events are batched per microtask, so a burst of mutations (e.g. a window
 * select) emits a single `selectionchange`. Elements and text items share
 * one selection order and one marker series.
 */
declare function createSelectionStore(options?: SelectionOptions): SelectionStore;

type Listener<T> = (event: T) => void;
/** Minimal typed event emitter. */
interface Emitter<Events extends object> {
    on<K extends keyof Events>(type: K, fn: Listener<Events[K]>): () => void;
    emit<K extends keyof Events>(type: K, event: Events[K]): void;
    /** Remove every listener. */
    clear(): void;
}
declare function createEmitter<Events extends object>(): Emitter<Events>;

/** Keys that can act as the DCI modifier. `Alt` is Option on macOS. */
type ModifierKey = 'Alt' | 'Shift' | 'Control' | 'Meta';
type ModifierEvent = Pick<KeyboardEvent, 'altKey' | 'shiftKey' | 'ctrlKey' | 'metaKey'>;
/**
 * Whether `mod` is held. Reads the event flag (`altKey`, …) rather than
 * `event.key`, because Option on macOS changes printable characters.
 */
declare const hasModifier: (e: ModifierEvent, mod: ModifierKey) => boolean;
/**
 * Match a key combo such as `'Enter'`, `'Alt+Enter'` or `'Shift+ArrowUp'`.
 * Listed modifiers must be held; other modifiers are ignored unless `exact`.
 */
declare function matchesCombo(e: KeyboardEvent, combo: string, exact?: boolean): boolean;
/** Whether `el` accepts text input (`input`, `textarea`, `select`, contenteditable). */
declare function isEditable(el: Element | null): boolean;
/** Attribute marking DCI's own UI (the shadow host); its events are ignored. */
declare const DCI_UI_ATTRIBUTE = "data-dci-ui";
/** Whether `e` originated inside DCI's own UI. */
declare const isFromDciUi: (e: Event) => boolean;

/** Keyboard map, active while a selection exists. Each key can be remapped or `false`. */
interface KeyboardBindings {
    parent: string | false;
    child: string | false;
    prevSibling: string | false;
    nextSibling: string | false;
    /** Held with an arrow to extend the selection instead of moving it. */
    extendModifier: ModifierKey | false;
    clear: string | false;
    /** Selects the focused element's node without a pointer. */
    selectFocused: string | false;
}
/** Gesture bindings (SPEC §4.2–4.3). Every entry can be disabled with `false`. */
interface Bindings {
    /** Mod+Click replaces the selection. */
    select: boolean;
    /** Extra modifier for Mod+<key>+Click, which toggles a node. */
    toggle: ModifierKey | false;
    /** Mod+Wheel moves the hover target up and down the tree. */
    wheelTraverse: boolean;
    /** Mod+Drag window select. */
    windowSelect: boolean;
    /** Mod+Double-click selects same-type siblings (double-tap in Select mode). */
    selectSameType: boolean;
    /** Long-pressing a node on a touch screen turns Select mode on and selects it (default `false`). */
    longPress: boolean;
    /** Capture a live text range (when one exists); `false` disables the keyboard path only. Default `'Alt+Enter'`. */
    textSelect: string | false;
    keyboard: KeyboardBindings | false;
}
type BindingsConfig = Partial<Omit<Bindings, 'keyboard'>> & {
    keyboard?: Partial<KeyboardBindings> | false;
};
declare const DEFAULT_KEYBOARD_BINDINGS: KeyboardBindings;
declare const DEFAULT_BINDINGS: Bindings;
/** Merge user bindings over the defaults. */
declare function resolveBindings(config?: BindingsConfig): Bindings;

/**
 * What a gesture handler did with an event:
 * - `'consume'`: DCI handled it; prevent the default and stop propagation
 * - `'handled'`: DCI acted but the host still sees the event
 * - nothing: not a DCI gesture; the event is left alone
 */
type GestureResult = 'consume' | 'handled' | void;
type ArmedEventMap = {
    pointermove: PointerEvent;
    pointerdown: PointerEvent;
    click: MouseEvent;
    dblclick: MouseEvent;
    wheel: WheelEvent;
};
type ArmedEventType = keyof ArmedEventMap;
interface InputOptions {
    /** Key that arms DCI. Default `'Alt'` (Option on macOS). */
    modifier?: ModifierKey;
    /** Where listeners are attached. Default `window`. */
    target?: Window;
}
interface InputManager {
    readonly modifier: ModifierKey;
    /** Whether the modifier is currently held (or Select mode is on). */
    isArmed(): boolean;
    /**
     * Select mode: stay armed without the modifier, until turned off. This is
     * how touch screens (no keyboard) reach the gestures.
     */
    setLocked(locked: boolean): void;
    /** Whether Select mode is on. */
    isLocked(): boolean;
    /** Called with `true` when Select mode turns on and `false` when it turns off. */
    onLockChange(fn: (locked: boolean) => void): () => void;
    /** Handle an event type that is only listened to while armed. */
    on<K extends ArmedEventType>(type: K, fn: (e: ArmedEventMap[K]) => GestureResult): () => void;
    /**
     * Handle every non-modifier `keydown` (armed or not). Like `on`, handlers
     * run in registration order and the first `'consume'` stops the rest.
     */
    onKeyDown(fn: (e: KeyboardEvent) => GestureResult): () => void;
    /** Called with `true` on arm and `false` on disarm. */
    onArmChange(fn: (armed: boolean) => void): () => void;
    /**
     * Swallow the click a browser fires right after a drag gesture. `within`
     * (ms) waits longer for it: touch browsers send it a task or two later.
     */
    suppressNextClick(within?: number): void;
    /** Detach every listener. */
    destroy(): void;
}
/**
 * Tracks the DCI modifier and routes events to gesture handlers.
 *
 * While idle only `keydown`, `keyup` and `blur` are attached. Holding the
 * modifier arms DCI, which attaches the pointer, click and wheel listeners
 * (capture phase) until the modifier is released, the window blurs, or the
 * page is hidden. Events from DCI's own UI are ignored, and events are only
 * swallowed when a handler reports a DCI gesture. While locked (Select mode)
 * it stays armed with no modifier held.
 */
declare function createInputManager(options?: InputOptions): InputManager;

/**
 * The hover target shared by gestures: the leaf under the pointer, plus an
 * optional depth offset (Mod+Wheel) that moves the target up its DCI chain.
 */
interface HoverState {
    /** Node resolved directly under the pointer. */
    leaf(): Element | null;
    /** Current target: `leaf` moved up `depth` levels. */
    node(): Element | null;
    depth(): number;
    /** Targets from the leaf (index 0) up to the top-level node. */
    chain(): Element[];
    /** Point at a new leaf; resets the depth when the leaf changes. */
    setLeaf(leaf: Element | null): void;
    /** Move up (`> 0`) the chain, clamped to its ends. */
    setDepth(depth: number): void;
}
declare function createHoverState(tree: DciTree, bus: Emitter<InteractionEvents>): HoverState;

/**
 * The text-selection plumbing `createDci()` builds from agent A's
 * `captureTextRange` / selection store / highlight module and hands to the
 * gestures through `GestureContext.textSelection`. Every method reads the
 * live native selection at call time — never on a delay (spec §4.3).
 */
interface TextSelectionPlumbing {
    /** `false` when `textSelection: false` — every gesture becomes a no-op. */
    enabled: boolean;
    /** `maxTextSelectionLength` (default 2000). */
    maxLength: number;
    /** Pill label when the chat is closed (config `textSelectionAction`). */
    actionLabel: string;
    /** The live native selection as a text item, or `null` when invalid. */
    getLiveItem(): TextSelectionItem | null;
    /** Whether a live valid text range exists right now. */
    hasLiveRange(): boolean;
    /** Capture the live range now; `null` when there is none / it is invalid. */
    captureLive(): TextSelectionItem | null;
    /** Add an already-captured item (the Alt+Click pointerdown snapshot). */
    addItem(item: TextSelectionItem): boolean;
    /** Whether the chat popover/panel is currently open. */
    isChatOpen(): boolean;
    /** Open the chat (focus moves to its input, as `controller.open()` does). */
    openChat(): void;
}
interface TextPillOptions {
    /** The plumbing built by `createDci()`; `undefined` disables the pill. */
    plumbing?: TextSelectionPlumbing;
    /** Emit a polite announcement (the interaction bus). */
    announce?: (text: string) => void;
    /** Where the `<dci-root>` host lives. Default `document.body`. */
    container?: Element;
}
interface TextPill {
    /** Whether the pill is currently shown. */
    readonly visible: boolean;
    /** Re-check the live selection and show/hide the pill accordingly. */
    refresh(): void;
    /** Hide the pill now. Returns whether it was visible. */
    hide(): boolean;
    destroy(): void;
}
declare const TEXT_PILL_CSS = "\n.text-pill {\n  position: fixed; z-index: 1; display: none;\n  padding: 6px 12px; border-radius: 999px;\n  border: 1px solid var(--dci-border);\n  background: var(--dci-accent); color: var(--dci-on-accent);\n  box-shadow: var(--dci-shadow);\n  font: 600 13px/1.4 var(--dci-font, system-ui, sans-serif);\n  cursor: pointer; white-space: nowrap; touch-action: manipulation;\n}\n.text-pill[data-visible='true'] { display: block; }\n.text-pill:hover { filter: brightness(1.08); }\n";
/** Whether `node` sits inside an editable field or DCI's own UI. */
declare function isTextSelectionTarget(node: Node | null): boolean;
/**
 * Whether an event target counts as inside `range` when there is no layout
 * to test against: the target is the range's container element, or inside
 * it. (An ancestor of the container, such as `<body>`, does not count —
 * every click on the page would otherwise be "inside the selection".)
 */
declare function rangeContainsTarget(range: Range, target: Node): boolean;
/**
 * Whether a point (viewport coordinates) lies inside `range`. Uses the
 * range's client rects when layout exists; without layout (happy-dom) falls
 * back to whether the event target sits inside the range's common ancestor.
 */
declare function rangeContainsPoint(range: Range, x: number, y: number, target?: EventTarget | null): boolean;
/**
 * The floating pill: a real `<button>` in the Shadow DOM chat layer, shown
 * on selection settle next to a valid text range. Tapping it captures the
 * range; if no chat is open the chat opens with focus on the input, if one
 * is open the item is added silently. It never auto-sends.
 */
declare function createTextPill(options: TextPillOptions): TextPill;
/**
 * Gesture wiring for the pill. It never appears during an Alt-armed drag
 * (Alt+Drag window select) or in Select mode, and it never appears for
 * selections inside DCI's own UI or editable fields. Esc is coordinated
 * through the existing `onEscape` chain: the pill wraps it, so the first
 * Esc dismisses a visible pill before the chat closes or the selection
 * clears (spec §4.4).
 */
declare const textPillGesture: Gesture;

type Theme = 'light' | 'dark' | 'auto';
type LayerName = 'overlay' | 'chat' | 'live-region';
interface UiHostOptions {
    /** Where the host element is appended. Default `document.body`. */
    container?: Element;
    /** Default `'auto'` (follows `prefers-color-scheme`). */
    theme?: Theme;
}
interface UiHost {
    readonly element: HTMLElement;
    readonly shadow: ShadowRoot;
    layer(name: LayerName): HTMLElement;
    /** Add a stylesheet (CSS text) to the shadow root. Returns a remover. */
    addStyles(css: string): () => void;
    setTheme(theme: Theme): void;
}
declare const HOST_TAG = "dci-root";
/**
 * Theme tokens. Custom properties inherit through the shadow boundary, so a
 * host page can override any of them, e.g. `dci-root { --dci-accent: hotpink }`.
 */
declare const BASE_CSS = "\n:host {\n  all: initial;\n  position: fixed;\n  inset: 0;\n  pointer-events: none;\n  z-index: var(--dci-z, 2147483000);\n  box-sizing: border-box;\n  color-scheme: light dark;\n  font: 13px/1.4 var(--dci-font, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);\n  color: var(--dci-fg);\n  --dci-accent: #2563eb;\n  --dci-hover: #2563eb;\n  --dci-selected: #2563eb;\n  --dci-on-selected: #ffffff;\n  --dci-preview: #7c3aed;\n  --dci-bg: #ffffff;\n  --dci-fg: #0f172a;\n  --dci-muted: #64748b;\n  --dci-border: #e2e8f0;\n  --dci-radius: 6px;\n  --dci-shadow: 0 4px 16px rgb(15 23 42 / 0.12);\n  --dci-on-accent: #ffffff;\n  --dci-surface: #f1f5f9;\n  --dci-danger: #b91c1c;\n  --dci-success: #15803d;\n}\n:host([data-theme='dark']) {\n  --dci-accent: #60a5fa;\n  --dci-hover: #60a5fa;\n  --dci-selected: #60a5fa;\n  --dci-on-selected: #0f172a;\n  --dci-preview: #a78bfa;\n  --dci-bg: #0f172a;\n  --dci-fg: #f1f5f9;\n  --dci-muted: #94a3b8;\n  --dci-border: #334155;\n  --dci-shadow: 0 4px 16px rgb(0 0 0 / 0.5);\n  --dci-on-accent: #0f172a;\n  --dci-surface: #1e293b;\n  --dci-danger: #fca5a5;\n  --dci-success: #86efac;\n}\n@media (prefers-color-scheme: dark) {\n  :host([data-theme='auto']) {\n    --dci-accent: #60a5fa;\n    --dci-hover: #60a5fa;\n    --dci-selected: #60a5fa;\n    --dci-on-selected: #0f172a;\n    --dci-preview: #a78bfa;\n    --dci-bg: #0f172a;\n    --dci-fg: #f1f5f9;\n    --dci-muted: #94a3b8;\n    --dci-border: #334155;\n    --dci-shadow: 0 4px 16px rgb(0 0 0 / 0.5);\n    --dci-on-accent: #0f172a;\n    --dci-surface: #1e293b;\n    --dci-danger: #fca5a5;\n    --dci-success: #86efac;\n  }\n}\n*, *::before, *::after { box-sizing: border-box; }\n[data-layer] { position: fixed; inset: 0; pointer-events: none; }\n[data-layer='chat'] > * { pointer-events: auto; }\n[data-layer='live-region'] {\n  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;\n  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; inset: auto;\n}\n";
/**
 * Get the shared UI host for a container, creating it on first use. Every
 * DCI instance shares one host per container; each `acquire` must be paired
 * with a `release`, and the last release removes the host and everything in it.
 */
declare function acquireUiHost(options?: UiHostOptions): {
    host: UiHost;
    release: () => void;
};

type OverlayMode = 'boxes' | 'outline';
type LabelMode = 'hover' | 'all' | 'none';
interface OverlayOptions {
    /** `'boxes'` (default) draws in the shadow layer; `'outline'` styles targets inline. */
    mode?: OverlayMode;
    /** Which boxes get a name tag. Default `'hover'` (hover and primary). */
    labels?: LabelMode;
    /** Attribute used to read labels. Default `data-dci`. */
    attribute?: string;
    /** Inferred annotations, for labels of unannotated nodes. */
    infer?: InferAnnotation;
    /** Observed for layout changes while boxes are shown. Default `document.body`. */
    root?: Element;
    /** Badge text for a selected node (`"A"`), or `null` for none. Boxes mode only. */
    marker?: (el: Element) => string | null;
}
interface Overlay {
    /** Hover target; `depth` is the Mod+Wheel offset shown in the label (`▲1`). */
    setHover(el: Element | null, meta?: {
        depth?: number;
    }): void;
    setSelected(els: Element[], primary?: Element | null): void;
    /** Window-select candidates before release. */
    setPreview(els: Element[]): void;
    setMarquee(marquee: {
        rect: Rect;
        mode: 'contain' | 'touch';
    } | null): void;
    /** Short shake on the primary box (keyboard hit an edge of the tree). */
    boundary(): void;
    /** Attention pulse, e.g. for the `highlight` client action. */
    flash(el: Element): void;
    destroy(): void;
}
declare const OVERLAY_CSS = "\n.box {\n  position: fixed; left: 0; top: 0; display: none;\n  border-radius: var(--dci-radius);\n  will-change: transform;\n}\n.box.hover { border: 2px dashed var(--dci-hover); }\n.box.selected {\n  border: 2px solid var(--dci-selected);\n  background: color-mix(in srgb, var(--dci-selected) 12%, transparent);\n}\n.box.primary { border-width: 3px; }\n.box.preview {\n  border: 1px solid var(--dci-preview);\n  background: color-mix(in srgb, var(--dci-preview) 10%, transparent);\n}\n.box.flash { border: 3px solid var(--dci-accent); animation: dci-pulse 0.7s ease-out 2; }\n.box.shake { animation: dci-shake 0.3s ease-in-out; }\n.label {\n  position: absolute; left: -2px; bottom: 100%;\n  max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;\n  padding: 1px 6px; border-radius: 4px 4px 0 0;\n  font: 600 11px/16px var(--dci-font, system-ui, sans-serif);\n  color: #fff; background: var(--dci-accent);\n}\n.box.hover .label { background: var(--dci-hover); }\n.label.inside { top: 0; bottom: auto; left: 0; border-radius: 0 0 4px 0; }\n.label.inside.beside { left: auto; right: 0; border-radius: 0 0 0 4px; }\n.box > .marker {\n  position: absolute; left: -2px; top: -2px;\n  min-width: 18px; height: 18px; padding: 0 4px; box-sizing: border-box;\n  border-radius: var(--dci-radius) 0 4px 0; text-align: center;\n  font: 700 11px/18px var(--dci-font, system-ui, sans-serif);\n  color: var(--dci-on-selected); background: var(--dci-selected);\n}\n.box.primary > .marker { left: -3px; top: -3px; }\n.edge {\n  position: fixed; left: 0; top: 0; display: none; width: 10px; height: 10px;\n  margin: -5px 0 0 -5px; border-radius: 50%;\n  background: var(--dci-selected); box-shadow: 0 0 0 2px var(--dci-bg);\n}\n.marquee {\n  position: fixed; left: 0; top: 0; display: none;\n  border: 1px solid var(--dci-accent);\n  background: color-mix(in srgb, var(--dci-accent) 8%, transparent);\n}\n.marquee.touch { border-style: dashed; }\n@keyframes dci-pulse {\n  0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--dci-accent) 60%, transparent); }\n  100% { box-shadow: 0 0 0 12px transparent; }\n}\n@keyframes dci-shake {\n  0%, 100% { translate: 0; }\n  25% { translate: -4px; }\n  75% { translate: 4px; }\n}\n@media (prefers-reduced-motion: reduce) {\n  .box, .box.flash, .box.shake { animation: none !important; }\n}\n";
/** Name shown in labels: `label ?? type ?? tagName`. */
declare function labelFor(el: Element, source?: string | AnnotationSource): string;
/**
 * Draws hover, selected, primary and preview boxes in the host's overlay
 * layer. Boxes are `position: fixed`, moved with `transform`, and updated in
 * one animation-frame pass (read every rect, then write every box). Listeners
 * and observers exist only while something is shown.
 */
declare function createOverlay(host: UiHost, options?: OverlayOptions): Overlay;
/**
 * Lightweight mode: sets `outline` inline on targets and restores the exact
 * previous inline values afterwards. Trade-offs: outlines can be clipped by
 * `overflow: hidden`, it mutates host styles, and it has no labels. The
 * marquee is still drawn in the overlay layer.
 */
declare function createOutlineOverlay(host: UiHost, _options?: OverlayOptions): Overlay;

type SameTypeContext = Pick<GestureContext, 'tree' | 'selection' | 'options'>;
/**
 * Nodes of the same kind as `node` among its siblings, including `node`, in
 * document order. Typed nodes match on `type`; untyped ones match on tag name
 * only when `fallback` is on. Returns `[]` when there is nothing to match on.
 */
declare function sameTypeNodes(ctx: SameTypeContext, node: Element): Element[];
interface SelectSameTypeOptions {
    /** Add to the selection instead of replacing it. */
    add?: boolean;
}
/**
 * Select every same-type sibling of `node` (default: the primary node).
 * Returns the matched nodes; `maxSelection` still applies.
 */
declare function selectSameType(ctx: SameTypeContext, node?: Element | null, { add }?: SelectSameTypeOptions): Element[];
/** Mod+Double-click selects all same-type siblings (Shift adds). */
declare const sameTypeGesture: Gesture;

interface Rect {
    left: number;
    top: number;
    right: number;
    bottom: number;
}
/** State emitted for the overlay (M3). Gestures render nothing themselves. */
interface InteractionEvents {
    /** Modifier pressed (`true`) or released (`false`). */
    arm: boolean;
    /** Select mode turned on (`true`) or off (`false`). */
    selectmode: boolean;
    /** Hover preview target; `depth` is how many levels Mod+Wheel moved above the leaf. */
    hover: {
        node: Element | null;
        depth: number;
    };
    /** Window-select rectangle in viewport coordinates, or `null` when the drag ends. */
    marquee: {
        rect: Rect;
        mode: 'contain' | 'touch';
    } | null;
    /** Nodes currently inside the marquee, before release. */
    marqueePreview: Element[];
    /** Keyboard navigation hit an edge of the tree. */
    navboundary: {
        direction: 'parent' | 'child' | 'prev' | 'next';
    };
    /** Text for the polite live region. */
    announce: string;
    /** Pulse an element in the overlay (e.g. hovering a context chip). */
    flash: Element;
}
interface OverlayConfig {
    /** `'boxes'` (default) or the lightweight `'outline'` mode. */
    mode?: OverlayMode;
    /** Which boxes get a name tag. Default `'hover'` (hover and primary). */
    labels?: LabelMode;
    /** Default `'auto'` (follows `prefers-color-scheme`). */
    theme?: Theme;
    /** Where the `<dci-root>` UI host is appended. Default `document.body`. */
    container?: Element;
}
interface InteractionOptions extends SelectionOptions {
    /** Built-in highlight overlay; `false` to render your own from the bus events. */
    overlay?: OverlayConfig | false;
    /** Key that arms DCI. Default `'Alt'`. */
    modifier?: ModifierKey;
    bindings?: BindingsConfig;
    /** Mod+Click on empty space clears the selection. Default `true`. */
    clearOnEmptyClick?: boolean;
    /** Let DCI clicks reach the host app too. Default `false` (they are swallowed). */
    passthroughClicks?: boolean;
    /**
     * Called on Esc before the selection is cleared. Return `true` when it
     * handled the key (e.g. closed the chat), so the selection is kept.
     */
    onEscape?: () => boolean;
    /** Window select picks the innermost (`'leaf'`, default) or outermost (`'top'`) matches. */
    windowSelectLevel?: 'leaf' | 'top';
    /**
     * Text-selection plumbing (see `text-pill.ts`), built by `createDci()`
     * from `captureTextRange` / the selection store / the highlight module.
     * `false` disables the pill, Alt+Click-on-range and Alt+Enter capture;
     * element selection is untouched. Absent in headless / custom setups
     * that do not wire text selection.
     */
    textSelection?: TextSelectionPlumbing | false;
    /** Gesture modules to attach. Defaults to every built-in gesture. */
    gestures?: Gesture[];
    /**
     * Share an existing selection store, e.g. to keep the selection across a
     * rebuild. A shared store is not destroyed with the interactions.
     */
    selection?: SelectionStore;
    /** Share an existing event bus. A shared bus is not cleared on destroy. */
    bus?: Emitter<InteractionEvents>;
}
interface GestureContext {
    options: InteractionOptions;
    bindings: Bindings;
    input: InputManager;
    tree: DciTree;
    selection: SelectionStore;
    bus: Emitter<InteractionEvents>;
    hover: HoverState;
    /** Text-selection plumbing, when wired (see `InteractionOptions.textSelection`). */
    textSelection?: TextSelectionPlumbing;
}
/** A gesture wires itself to the context and returns its cleanup. */
type Gesture = (ctx: GestureContext) => () => void;
interface Interactions extends GestureContext {
    /** Select all same-type siblings of `node` (default: the primary node). */
    selectSameType(node?: Element | null, options?: SelectSameTypeOptions): Element[];
    destroy(): void;
}
/** Built-in gestures and the overlay that draws their state. */
declare const DEFAULT_GESTURES: Gesture[];
/**
 * Wire the input manager, DCI tree, selection store and gesture modules
 * together. Every piece is exposed so hosts can listen, extend or replace it.
 */
declare function createInteractions(options?: InteractionOptions): Interactions;

/** The element an event really hit, looking through open shadow roots. */
declare function eventTarget(e: Event): Element | null;
/** Whether `el` sits inside the instance's root (through shadow roots). */
declare const inRoot: (ctx: Pick<GestureContext, "options">, el: Element | null) => boolean;
/**
 * The DCI node for a pointer target: the nearest annotated node, or with
 * `fallback` on, the raw element itself (when inside the root).
 */
declare function resolveTarget(ctx: GestureContext, target: Element | null): Element | null;
/** Hover preview: while armed, track the node under the pointer once per frame. */
declare const hoverGesture: Gesture;
/**
 * Alt+Click on a live text range (spec §3.2, §4.3). Capture-on-pointerdown:
 * the Phase 0 spike proved the native range is intact at pointerdown in
 * Chromium, Firefox and WebKit, and that the marquee gesture's pointerdown
 * `preventDefault()` is what keeps it alive past the click — so the range
 * is read here, at pointerdown, never on a delay, and the snapshot is held
 * until the click that follows. The click handler runs before
 * `clickGesture` (this gesture is registered before it in
 * `DEFAULT_GESTURES`): when a pending snapshot exists it adds the text
 * item instead of selecting the node, and consumes the click so the node
 * is never selected. An Alt+Click outside the live range leaves `pending`
 * empty and behaves exactly as today.
 */
declare const textPointerGesture: Gesture;
/**
 * Mod+Click selects (replacing the selection); Mod+<toggle>+Click toggles.
 * In Select mode every click (tap) toggles, so taps build up a selection.
 * When Mod+Wheel moved the hover target up, the click uses that target.
 */
declare const clickGesture: Gesture;

/** Scroll distance (px) per level. Trackpads send many small deltas. */
declare const WHEEL_STEP = 40;
/** Normalize a wheel delta to pixels. */
declare function wheelPixels(e: Pick<WheelEvent, 'deltaY' | 'deltaMode'>): number;
/**
 * Mod+Wheel moves the hover target along its DCI chain: wheel up toward the
 * root, wheel down back toward the leaf under the pointer. Deltas accumulate
 * so one level is one `WHEEL_STEP`, and the page never scrolls while armed.
 */
declare const wheelGesture: Gesture;

type MarqueeMode = 'contain' | 'touch';
/** Rectangle spanning two points, in any drag direction. */
declare function rectFromPoints(x1: number, y1: number, x2: number, y2: number): Rect;
/** Left→right drags select contained nodes; right→left drags select touched nodes. */
declare const marqueeMode: (startX: number, currentX: number) => MarqueeMode;
declare const contains: (outer: Rect, inner: Rect) => boolean;
declare const intersects: (a: Rect, b: Rect) => boolean;
declare const offsetRect: (r: Rect, dx: number, dy: number) => Rect;
interface Candidate {
    el: Element;
    /** Rect in page coordinates (viewport rect + scroll at measure time). */
    rect: Rect;
    /** Index of the nearest candidate ancestor, or -1. */
    parent: number;
}
/**
 * Candidates hit by `box` in `mode`, reduced to the innermost (`'leaf'`) or
 * outermost (`'top'`) matches. In `touch` mode a node enclosing the whole box
 * only counts when nothing inside it is hit. O(n × depth); rects are measured
 * up front.
 */
declare function hitTest(candidates: Candidate[], box: Rect, mode: MarqueeMode, level?: 'leaf' | 'top'): Element[];

/** Pointer travel (px) before a press becomes a drag instead of a click. */
declare const DRAG_THRESHOLD = 4;
/** Distance (px) from a viewport edge that starts auto-scrolling. */
declare const AUTOSCROLL_EDGE = 24;
/** Maximum auto-scroll speed (px per frame). */
declare const AUTOSCROLL_SPEED = 20;
/** Every navigable DCI node under the root, with parent links. */
declare function collectCandidates(tree: DciTree, root: Element): Candidate[];
/**
 * Mod+Drag window select. Left→right selects nodes fully inside the box;
 * right→left selects nodes it touches. Shift (or Select mode) adds, Ctrl/Cmd
 * subtracts (whichever isn't the DCI modifier), Esc cancels. Rects are measured once at
 * drag start (and after scrolling), so each frame is a plain rectangle test.
 */
declare const marqueeGesture: Gesture;

/** How long (ms) a touch must rest on a node to become a long press. */
declare const LONG_PRESS_MS = 500;
/** Finger travel (px) that turns a press into a scroll instead of a long press. */
declare const LONG_PRESS_SLOP = 10;
/** Two taps within this time (ms) and distance (px) are a double tap. */
declare const DOUBLE_TAP_MS = 350;
declare const DOUBLE_TAP_SLOP = 30;
/** Class on the root while Select mode is on. */
declare const SELECT_MODE_CLASS = "dci-select-mode";
/**
 * Select mode: while `input.setLocked(true)` holds DCI armed, the root gets
 * touch-friendly CSS (drag selects instead of scrolling), the change is
 * announced, and a double tap selects every node of the same type.
 */
declare const selectModeGesture: Gesture;
/**
 * Long-pressing an annotated node on a touch screen turns Select mode on and
 * selects that node. Only annotated nodes take part, so the host app keeps
 * its own long press (text selection, context menu) everywhere else.
 */
declare const longPressGesture: Gesture;

/** Human-readable name: label, then id, then tag name. */
declare function nodeName(el: Element, source?: string | AnnotationSource): string;
/**
 * Screen-reader description of a node and its position among same-type
 * siblings, e.g. `"Invoice #123, invoice 3 of 20"`.
 */
declare function describeNode(el: Element, tree: DciTree, source?: string | AnnotationSource): string;
/**
 * A polite `aria-live` region, rendered into `parent` (normally the UI
 * host's `live-region` layer) or, without one, a hidden `[data-dci-ui]` host.
 */
declare function createAnnouncer(parent?: Element | ShadowRoot): {
    announce(text: string): void;
    element: () => HTMLElement | null;
    destroy(): void;
};
/** Speak `announce` bus events through a live region in the DCI UI host. */
declare const announceGesture: Gesture;

/**
 * Keyboard navigation while a selection exists (and focus is not in an
 * editable field): arrows move the primary node through the DCI tree,
 * Shift+arrow extends, Esc clears. `Alt+Enter` selects the focused
 * element's node without a pointer. Keys are only consumed when handled,
 * and never while focus is inside a dialog (the host app's Esc must work).
 */
declare const keyboardGesture: Gesture;

/** The named highlight registered in `CSS.highlights` for captured text. */
declare const TEXT_HIGHLIGHT_NAME = "dci-text";
/** A second, stronger highlight used briefly by `flash()`. */
declare const TEXT_FLASH_HIGHLIGHT_NAME = "dci-text-flash";
/**
 * Deviation from spec §7 (recorded here and in the implementation report):
 * `::highlight()` rules only apply to text inside the tree that owns the
 * stylesheet, so the rule cannot live in the Shadow DOM stylesheet the spec
 * names — a shadow stylesheet can only highlight text inside that shadow
 * root, never the host page's text. The rule therefore lives in a
 * document-level adopted stylesheet (with an injected `<style>` fallback,
 * mirroring `ui-host.ts`'s `adopt()`), in the theme accent colour.
 */
declare const TEXT_HIGHLIGHT_CSS = "\n::highlight(dci-text) {\n  background-color: rgb(37 99 235 / 0.35);\n  color: inherit;\n}\n::highlight(dci-text-flash) {\n  background-color: rgb(37 99 235 / 0.65);\n  color: inherit;\n}\n@media (prefers-color-scheme: dark) {\n  ::highlight(dci-text) { background-color: rgb(96 165 250 / 0.45); }\n  ::highlight(dci-text-flash) { background-color: rgb(96 165 250 / 0.75); }\n}\n";
/** How long `flash()` keeps the intensified highlight (ms). */
declare const TEXT_FLASH_MS = 1400;
interface TextHighlightOptions {
    /**
     * Re-resolve a node's range after the DOM changes (A's `deserializeRange`).
     * Without it, `refresh()` re-registers the stored ranges as they are.
     */
    resolve?: (node: DciContextNode) => Range | null;
    /**
     * The highlight registry to use. Defaults to the global `CSS.highlights`;
     * injectable so tests can run where the Highlight API is absent.
     */
    registry?: {
        set(name: string, highlight: {
            add(range: Range): void;
        }): void;
        delete(name: string): void;
        has(name: string): boolean;
    } | null;
    /** Highlight constructor. Defaults to the global `Highlight`. */
    HighlightCtor?: new (...ranges: Range[]) => {
        add(range: Range): void;
    };
    /** Document the stylesheet is installed in. Default `document`. */
    doc?: Document;
}
interface TextHighlight {
    /** Whether the CSS Custom Highlight API is available (or was injected). */
    readonly supported: boolean;
    /** Register (or re-register) one item's highlight. */
    register(item: TextSelectionItem): void;
    /** Remove one item's highlight, by item, node or key. */
    remove(item: TextSelectionItem | DciContextNode | string): void;
    /** Remove the highlight for a context node (chip removal path). */
    removeForNode(node: DciContextNode): void;
    /** Remove every highlight. */
    clear(): void;
    /** Re-register every stored item (after DOM changes), resolving ranges first. */
    refresh(): void;
    /**
     * Scroll a range into view (nearest) and briefly intensify its highlight,
     * mirroring the overlay's `flash` for elements.
     */
    flash(item: TextSelectionItem): void;
    /** Number of items currently tracked. */
    readonly size: number;
    destroy(): void;
}
/** Whether the CSS Custom Highlight API exists in this environment. */
declare function highlightSupported(): boolean;
/**
 * CSS Custom Highlight management for captured text items: one named
 * highlight per item in `CSS.highlights`, removed on chip removal / clear,
 * re-registered after DOM changes where the range still resolves. Every
 * method is a no-op (never throws) when the Highlight API is absent — the
 * chip and its context item remain valid regardless (spec §7 fallback).
 */
declare function createTextHighlight(options?: TextHighlightOptions): TextHighlight;

/** Draws M2 state (hover, selection, marquee, boundaries) with the overlay. */
declare const overlayGesture: Gesture;

/**
 * How DCI talks to a backend. The default speaks the SSE protocol over
 * `fetch`; adapters (Vercel AI SDK, AG-UI, WebSocket, …) implement the same
 * interface, so swapping one in needs no other changes.
 */
interface Transport {
    send(request: DciRequest, options: {
        signal: AbortSignal;
    }): AsyncIterable<DciEvent>;
}
type HeadersInput$1 = Record<string, string> | Headers;
interface SSETransportOptions {
    /** URL to `POST` requests to. */
    endpoint: string;
    /** Extra headers, or a (possibly async) function evaluated on every request. */
    headers?: HeadersInput$1 | (() => HeadersInput$1 | Promise<HeadersInput$1>);
    /** Custom `fetch`, e.g. an auth wrapper or a test double. Default: global `fetch`. */
    fetch?: typeof fetch;
    /** Default `'same-origin'`. */
    credentials?: RequestCredentials;
    /** Receives protocol warnings. Default: dev-mode `console.warn`. */
    warn?: Warn;
}
/**
 * The default transport: `POST`s the request as JSON and reads the SSE
 * response. Failures become `error` events (HTTP status, `network`); an abort
 * ends quietly; a stream that stops without `done` gets a synthetic one.
 * There are no automatic retries: retrying is a user action.
 */
declare function createSSETransport(options: SSETransportOptions): Transport;

interface ActionContext {
    selection: SelectionStore;
    overlay: Pick<Overlay, 'flash'> | null;
    /** Elements whose `data-dci` id is `id` (short or JSON form), under the root. */
    resolve(id: string): Element[];
}
type ActionHandler = (args: Record<string, unknown>, ctx: ActionContext) => void | Promise<void>;
interface ActionError {
    name: string;
    args: Record<string, unknown>;
    error: unknown;
}
interface ActionRegistryOptions {
    selection: SelectionStore;
    /** Anything that can pulse an element, e.g. the overlay. */
    overlay?: Pick<Overlay, 'flash'> | null;
    /** Where ids are looked up. Default `document.body`. */
    root?: Element;
    attribute?: string;
    /**
     * Built-in actions to register: `true` (default) for all, `false` for none,
     * or a list such as `['highlight', 'scrollTo']`.
     */
    builtins?: boolean | BuiltinAction[];
    /** Called when a handler throws; the stream is never interrupted. */
    onError?: (error: ActionError) => void;
    warn?: Warn;
}
type BuiltinAction = 'highlight' | 'select' | 'scrollTo';
interface ActionRegistry {
    /**
     * Register a handler. The latest registration for a name wins (so a
     * built-in can be overridden); unsubscribing restores the previous one.
     */
    on(name: string, handler: ActionHandler): () => void;
    /** Run the handler for a `client-action` event. Never throws. */
    dispatch(name: string, args?: Record<string, unknown>): Promise<void>;
    has(name: string): boolean;
}
declare const BUILTIN_ACTIONS: Record<BuiltinAction, ActionHandler>;
/** Handlers for `client-action` events: the agent asking the page to act. */
declare function createActionRegistry(options: ActionRegistryOptions): ActionRegistry;

interface SessionOptions {
    /**
     * `'page'` (default): a new random id per page load (per `createSession`).
     * `'manual'`: you supply `id` and control it.
     */
    scope?: 'page' | 'manual';
    /** Fixed id or a function returning one. Required for `'manual'`. */
    id?: string | (() => string);
}
interface SessionChange {
    id: string;
    previous: string;
}
interface Session {
    readonly id: string;
    /**
     * Start a new conversation: rotates the id (or uses `newId`). Chat history
     * listeners clear on `sessionchange`; memory lives on the backend, which
     * only ever sees the new id.
     */
    reset(newId?: string): string;
    onChange(fn: (change: SessionChange) => void): () => void;
}
/** A random UUID, with a fallback for environments without `crypto.randomUUID`. */
declare function randomId(): string;
/**
 * The conversation id sent with every request. Conversations are not stored
 * in the browser: that is intentional, memory is the backend's job.
 */
declare function createSession(options?: SessionOptions): Session;

type ChatStatus = 'idle' | 'sending' | 'streaming' | 'error';
interface ToolStatus {
    id: string;
    name: string;
    label?: string;
    state: 'running' | 'ok' | 'failed';
}
interface ChatMessage {
    id: string;
    role: 'user' | 'assistant';
    text: string;
    /** Context sent with a user message. */
    context?: DciContextNode[];
    /** Suggested-action id, when the message came from an action. */
    action?: string;
    tools: ToolStatus[];
    error?: {
        message: string;
        code?: string;
    };
    /** The user pressed Stop before the answer finished. */
    stopped?: boolean;
    /** The assistant finished (done, error or stop). */
    complete?: boolean;
}
interface ChatState {
    status: ChatStatus;
    open: boolean;
    messages: readonly ChatMessage[];
    /** Context that will go with the next message (shown as chips). */
    pendingContext: readonly DciContextNode[];
    draft: string;
    /** Waiting for the user to confirm sending (see `confirmBeforeSend`). */
    confirm: {
        request: DciRequest;
    } | null;
    /** Transient notice, e.g. a send cancelled by `beforeSend`. */
    notice: 'cancelled' | null;
    /** Set when the last selection hit `maxSelection`. */
    limit: {
        shown: number;
        total: number;
    } | null;
}

type MaybePromise$1<T> = T | Promise<T>;
interface ChatControllerOptions {
    transport: Transport;
    selection: SelectionStore;
    /** Default: a new page-scoped session. */
    session?: Session;
    /** Runs `client-action` events. */
    actions?: ActionRegistry;
    /** How selected elements become context (match the selection store's options). */
    contextOptions?: ContextOptions;
    /**
     * `'turn'` (default) sends only context added since the last message (the
     * backend keeps history via `sessionId`); `'cumulative'` resends all of it.
     */
    contextMode?: 'turn' | 'cumulative';
    /** Sending while a reply streams: `'block'` (default) ignores it, `'queue'` waits. */
    concurrency?: 'block' | 'queue';
    /** Redact or enrich a request; return `false` to cancel it. */
    beforeSend?: (request: DciRequest) => MaybePromise$1<DciRequest | false>;
    /** Ask the user before sending: `true`, or decide per request. */
    confirmBeforeSend?: boolean | ((request: DciRequest) => boolean);
    /** Page info sent with each request. Default: `location.href` and `document.title`. */
    page?: () => {
        url: string;
        title: string;
    };
    /** Receives custom `x-…` events. */
    onCustomEvent?: (event: DciEvent) => void;
    /**
     * Clear the persistent highlight for a removed text item (the highlight
     * module, wired by `createDci()`). Without it, removing a text chip
     * still drops the context item; only its highlight lingers.
     */
    clearTextHighlight?: (node: DciContextNode) => void;
    /**
     * Extra privacy check for a text item before sending: return `true` when
     * the item must be stripped (e.g. its range intersects a private node).
     * `createDci()` supplies this from the deserialized range.
     */
    textPrivacy?: (node: DciContextNode) => boolean;
}
interface SendOptions {
    action?: string;
}
interface ChatController {
    getState(): ChatState;
    /** Called with each new state snapshot; returns an unsubscribe function. */
    subscribe(fn: (state: ChatState) => void): () => void;
    open(): void;
    close(): void;
    setDraft(text: string): void;
    /** Send `prompt` (default: the draft). Resolves `false` when nothing was sent. */
    send(prompt?: string, options?: SendOptions): Promise<boolean>;
    /** Abort the reply that is streaming. */
    stop(): void;
    /** Resend the last user message with the same context. */
    retry(): Promise<boolean>;
    /** Drop one context item (and deselect its element). */
    removeContext(node: DciContextNode): void;
    /** The page element behind a pending context item, or `null`. */
    elementFor(node: DciContextNode): Element | null;
    /** Answer a pending `confirmBeforeSend` prompt. */
    confirm(accept: boolean, options?: {
        dontAskAgain?: boolean;
    }): void;
    /** The exact request `send` would make next, after `beforeSend` (or `false`). */
    previewRequest(prompt?: string, options?: SendOptions): Promise<DciRequest | false>;
    readonly session: Session;
    destroy(): void;
}
/**
 * Framework-agnostic chat state machine. It snapshots the selection into
 * each user message, streams the reply through the transport, and exposes
 * immutable state (structurally shared), so any UI, or React's
 * `useSyncExternalStore`, can render it.
 */
declare function createChatController(options: ChatControllerOptions): ChatController;

interface SuggestedAction {
    id: string;
    label: string;
    /** Sent as the prompt; defaults to `label`. */
    prompt?: string;
    icon?: string;
    /** Extra filter on the current context. */
    when?: (nodes: readonly DciContextNode[]) => boolean;
    /** Offer when several nodes are selected. Default `true`. */
    multi?: boolean;
}
/** Actions per node `type`, with `'*'` for every selection, or a function. */
type ActionsConfig = Record<string, SuggestedAction[]> | ((nodes: readonly DciContextNode[]) => SuggestedAction[]);
/**
 * Actions to offer for the given context:
 * - one type selected: that type's actions, then `'*'`
 * - mixed types: actions every type offers (by id), then `'*'`
 * - `when` and `multi` filter further; duplicates (by id) are dropped
 */
declare function resolveActions(config: ActionsConfig | undefined, nodes: readonly DciContextNode[]): SuggestedAction[];

interface MarkdownOptions {
    /** Syntax-highlighting hook for fenced code; return a node to replace the plain text. */
    highlightCode?: (code: string, lang: string) => Node;
    /** Label for the copy button on code blocks. Default `'Copy'`. */
    copyLabel?: string;
    copiedLabel?: string;
}
/** Replaces the default renderer. Must treat `text` as untrusted. */
type RenderMarkdown = (text: string, options: MarkdownOptions) => Node;
/** `url` if it is an absolute http(s)/mailto link, otherwise `null`. */
declare function safeUrl(url: string): string | null;
/** Inline markdown to DOM nodes. Text only ever becomes text nodes. */
declare function renderInline(text: string): Node[];
/**
 * Small, safe markdown subset for model output: paragraphs, headings,
 * lists, quotes, rules, fenced code and inline code/bold/italic/links.
 * It builds DOM nodes directly (never `innerHTML`), so raw HTML in the
 * input is shown as text, and links are limited to http(s) and mailto.
 * An unterminated fence renders as code, which suits streaming.
 */
declare function renderMarkdown(text: string, options?: MarkdownOptions): DocumentFragment;

type AnchorTo = 'primary' | 'selection';
/** Union of the elements' viewport rects. */
declare function unionRect(els: Element[]): DOMRect;
interface Anchoring {
    /** Re-anchor to new targets (an empty list parks the popover in the corner). */
    setTargets(els: Element[]): void;
    /** Offset by a user drag; it survives re-anchoring until `resetNudge`. */
    nudge(dx: number, dy: number): void;
    resetNudge(): void;
    destroy(): void;
}
/**
 * Keeps `floating` next to its targets with floating-ui: it flips, shrinks
 * (`--dci-available-height`) and shifts at viewport edges, follows scroll and
 * resize, and is hidden (via `data-anchor-hidden`) while the targets are
 * scrolled out of view.
 */
declare function anchorFloating(floating: HTMLElement): Anchoring;

/** Every piece of text the default chat UI shows. Override any key for i18n. */
interface ChatStrings {
    /** The header without markers (nothing selected, or markers off). */
    title: string;
    /** The header's text before the selection's markers: "Ask about [A] [B]". */
    titleMarkers: string;
    placeholder: string;
    send: string;
    stop: string;
    retry: string;
    close: string;
    collapse: string;
    expand: string;
    resize: string;
    removeContext: (label: string) => string;
    moreContext: (count: number) => string;
    lessContext: string;
    unannotated: string;
    breadcrumb: string;
    limitReached: (shown: number, total: number) => string;
    actions: string;
    moreActions: string;
    confirmSend: string;
    confirm: string;
    cancel: string;
    dontAskAgain: string;
    cancelled: string;
    stopped: string;
    newMessages: string;
    steps: (count: number) => string;
    copy: string;
    copied: string;
    messages: string;
    you: string;
    assistant: string;
    errorTitle: string;
    emptyContext: string;
}
declare const DEFAULT_STRINGS: ChatStrings;
declare const resolveStrings: (overrides?: Partial<ChatStrings>) => ChatStrings;

type ChatMode = 'popover' | 'panel';
/** What the default UI and custom renderers can call. */
interface ChatUiApi {
    readonly controller: ChatController;
    readonly strings: ChatStrings;
    readonly selection: SelectionStore;
    mode(): ChatMode;
    setMode(mode: ChatMode): void;
    /** Pulse an element in the overlay. */
    flash(el: Element): void;
    /** Select `el` alone (as the ↑ key does) and announce it. */
    selectNode(el: Element): void;
    /** Send a suggested action. */
    runAction(action: SuggestedAction): void;
}
type Slot = (state: ChatState, api: ChatUiApi) => HTMLElement;
/** Replace any section of the default shell. */
interface ChatRenderers {
    header?: Slot;
    breadcrumb?: Slot;
    chips?: Slot;
    actions?: Slot;
    input?: Slot;
    message?: (message: ChatMessage, state: ChatState, api: ChatUiApi) => HTMLElement;
}
interface ChatUiOptions {
    controller: ChatController;
    /** The interaction wiring (`createInteractions()` returns a compatible object). */
    interactions: {
        selection: SelectionStore;
        tree?: DciTree;
        bus?: Emitter<InteractionEvents>;
    };
    /** Default `'popover'`. */
    mode?: ChatMode;
    /** Panel side. Default `'right'`. */
    side?: 'left' | 'right';
    /** Popover anchor: the primary node (default) or the whole selection's box. */
    anchor?: AnchorTo;
    /**
     * `'onSelect'` (default) opens shortly after a selection, leaving focus on
     * the page so arrow-key navigation keeps working; `'onAction'` opens when a
     * message is sent (e.g. `controller.send()` from the host); `false` leaves
     * opening to the host (`controller.open()`, which focuses the input).
     */
    autoOpen?: 'onSelect' | 'onAction' | false;
    /** Panel: set `--dci-chat-inset` on `<html>` so the host can make room. */
    pushContent?: boolean;
    /** Initial panel width in px. Default 380. */
    panelWidth?: number;
    /** Suggested actions per node `type`. */
    actions?: ActionsConfig;
    /** Chips shown before "+N more". Default 6. */
    maxChips?: number;
    /** Actions shown before the overflow menu. Default 4. */
    maxActions?: number;
    strings?: Partial<ChatStrings>;
    render?: ChatRenderers;
    /** Replace the built-in (safe subset) markdown renderer. Output is untrusted. */
    renderMarkdown?: RenderMarkdown;
    /** Syntax-highlighting hook for code blocks. */
    highlightCode?: (code: string, lang: string) => Node;
    /** Attribute used to read node labels. Default `data-dci`. */
    attribute?: string;
    /** Inferred annotations, for names of unannotated nodes (see `DciConfig.infer`). */
    infer?: InferAnnotation;
    theme?: Theme;
    /** Where the `<dci-root>` host lives. Default `document.body`. */
    container?: Element;
    /**
     * Text-selection support, wired by `createDci()`: `flash` scrolls a text
     * item's range into view and flashes its highlight (chip click, spec §3.5).
     */
    textSelection?: {
        /** Scroll the text item's range into view and flash its highlight. */
        flash(node: DciContextNode): void;
    };
}
interface ChatUi extends ChatUiApi {
    /** The chat element inside the shadow root. */
    readonly element: HTMLElement;
    /** Close the chat if open (for `interactions.onEscape`). Returns whether it did. */
    escape(): boolean;
    destroy(): void;
}
/**
 * The default chat shell: a popover anchored to the selection or a docked
 * panel, rendered from controller state into the DCI shadow root. Every
 * section can be swapped via `render`, or skip this entirely and build on
 * the headless controller.
 */
declare function createChatUi(options: ChatUiOptions): ChatUi;

/** Default chat styles, adopted into the DCI shadow root. Theme via `--dci-*` tokens. */
declare const CHAT_CSS = "\n.chat {\n  position: fixed; display: flex; flex-direction: column;\n  background: var(--dci-bg); color: var(--dci-fg);\n  border: 1px solid var(--dci-border); box-shadow: var(--dci-shadow);\n  overflow: hidden;\n}\n.chat[hidden], .tab[hidden] { display: none; }\n.chat[data-mode='popover'] {\n  width: min(380px, calc(100vw - 16px));\n  max-height: min(560px, calc(100vh - 16px), var(--dci-available-height, 100vh));\n  border-radius: calc(var(--dci-radius) * 2);\n  /* The inverse of the chat's background (dark on light, light on dark), so the\n     popover stands out over any page. Override with --dci-chat-border. */\n  border: 2px solid var(--dci-chat-border, var(--dci-fg));\n}\n.chat[data-mode='popover'][data-parked] { right: 16px; bottom: 16px; }\n.chat[data-mode='popover'][data-anchor-hidden] { visibility: hidden; }\n.chat[data-mode='panel'] {\n  top: 0; bottom: 0; width: var(--dci-chat-width, 380px); max-width: 90vw;\n}\n.chat[data-mode='panel'][data-side='right'] { right: 0; border-width: 0 0 0 1px; }\n.chat[data-mode='panel'][data-side='left'] { left: 0; border-width: 0 1px 0 0; }\n.resize {\n  position: absolute; top: 0; bottom: 0; width: 6px; cursor: ew-resize;\n  background: transparent; border: 0; padding: 0;\n}\n.chat[data-side='right'] .resize { left: -3px; }\n.chat[data-side='left'] .resize { right: -3px; }\n.resize:hover, .resize:focus-visible { background: var(--dci-accent); }\n.tab {\n  position: fixed; top: 50%; padding: 10px 6px; writing-mode: vertical-rl;\n  border: 1px solid var(--dci-border); background: var(--dci-bg); color: var(--dci-fg);\n  box-shadow: var(--dci-shadow); font: inherit; cursor: pointer;\n}\n.tab[data-side='right'] { right: 0; border-radius: var(--dci-radius) 0 0 var(--dci-radius); }\n.tab[data-side='left'] { left: 0; border-radius: 0 var(--dci-radius) var(--dci-radius) 0; }\n\nbutton { font: inherit; color: inherit; cursor: pointer; }\nbutton:disabled { cursor: default; opacity: 0.55; }\n:focus-visible { outline: 2px solid var(--dci-accent); outline-offset: 2px; }\n.icon {\n  border: 0; background: transparent; padding: 2px 6px; border-radius: var(--dci-radius);\n  color: var(--dci-muted); line-height: 1;\n}\n.icon:hover { background: var(--dci-surface); color: var(--dci-fg); }\n\n.head {\n  display: flex; align-items: center; gap: 4px; padding: 8px 8px 8px 12px;\n  border-bottom: 1px solid var(--dci-border);\n}\n.chat[data-mode='popover'] .head { cursor: grab; }\n.head h2 { flex: 1; margin: 0; font-size: 13px; font-weight: 600; }\n\n.crumbs { padding: 6px 12px 0; }\n.crumbs ol { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; margin: 0; padding: 0; list-style: none; }\n.crumbs li { display: flex; align-items: center; gap: 2px; color: var(--dci-muted); }\n.crumbs li + li::before { content: '\u203A'; padding: 0 2px; }\n.crumbs button {\n  border: 0; background: transparent; padding: 1px 4px; border-radius: 4px;\n  color: var(--dci-muted); max-width: 16ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;\n}\n.crumbs button:hover { background: var(--dci-surface); color: var(--dci-fg); }\n.crumbs [aria-current] { color: var(--dci-fg); font-weight: 600; }\n\n.chips { display: flex; flex-wrap: wrap; gap: 4px; padding: 8px 12px 0; }\n.chips:empty { display: none; }\n.chip {\n  display: inline-flex; align-items: center; max-width: 100%;\n  border: 1px solid var(--dci-border); border-radius: 999px; background: var(--dci-surface);\n}\n.chip[data-fallback] { border-style: dashed; }\n.chip > button { border: 0; background: transparent; padding: 2px 4px 2px 8px; border-radius: 999px; }\n.chip .name { max-width: 20ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.chip small { color: var(--dci-muted); margin-left: 4px; }\n.chip[data-marker] > button:first-child { display: inline-flex; align-items: center; padding-left: 3px; }\n.chat .marker {\n  display: inline-block; min-width: 16px; height: 16px; padding: 0 3px; border-radius: 3px;\n  font-size: 10px; font-weight: 700; line-height: 16px; text-align: center; vertical-align: 1px;\n  color: var(--dci-on-selected); background: var(--dci-selected);\n}\n.chip .marker { margin-right: 6px; }\n.chip > button.x { padding: 2px 8px 2px 2px; color: var(--dci-muted); }\n.chip > button.x:hover { color: var(--dci-fg); }\n.more { border: 1px dashed var(--dci-border); border-radius: 999px; background: transparent; padding: 2px 8px; }\n.hint, .notice, .limit { margin: 0; padding: 6px 12px 0; color: var(--dci-muted); font-size: 12px; }\n.notice:empty, .limit:empty { display: none; }\n\n.log {\n  flex: 1; min-height: 60px; overflow-y: auto; padding: 8px 12px;\n  display: flex; flex-direction: column; gap: 10px; overscroll-behavior: contain;\n}\n.log:empty { display: none; }\n.chat[data-mode='panel'] .log:empty { display: flex; }\n.msg { max-width: 100%; overflow-wrap: anywhere; }\n.msg.user { align-self: flex-end; max-width: 85%; }\n.msg.user .body {\n  padding: 6px 10px; border-radius: 12px 12px 2px 12px;\n  background: var(--dci-accent); color: var(--dci-on-accent); white-space: pre-wrap;\n}\n.msg .meta { color: var(--dci-muted); font-size: 11px; text-align: right; margin-top: 2px; }\n.msg.assistant .body > :first-child { margin-top: 0; }\n.msg.assistant .body > :last-child { margin-bottom: 0; }\n.body p, .body ul, .body ol, .body blockquote, .body .code { margin: 0 0 8px; }\n.body ul, .body ol { padding-left: 20px; }\n.body h3, .body h4, .body h5, .body h6 { margin: 10px 0 6px; font-size: 13px; }\n.body blockquote { padding-left: 8px; border-left: 3px solid var(--dci-border); color: var(--dci-muted); }\n.body a { color: var(--dci-accent); }\n.body code { font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace; background: var(--dci-surface); padding: 0 3px; border-radius: 3px; }\n.body hr { border: 0; border-top: 1px solid var(--dci-border); }\n.code { position: relative; }\n.code pre { margin: 0; padding: 8px; overflow-x: auto; background: var(--dci-surface); border-radius: var(--dci-radius); }\n.code pre code { padding: 0; background: none; }\n.copy {\n  position: absolute; top: 4px; right: 4px; padding: 1px 6px; font-size: 11px;\n  border: 1px solid var(--dci-border); border-radius: 4px; background: var(--dci-bg);\n}\n.typing::after { content: '\u2026'; color: var(--dci-muted); animation: dci-blink 1s steps(2) infinite; }\n\n.tools { margin: 0 0 6px; padding: 0; list-style: none; color: var(--dci-muted); font-size: 12px; }\ndetails.tools summary { cursor: pointer; }\ndetails.tools ul { margin: 4px 0 0; padding: 0; list-style: none; }\n.tool { display: flex; align-items: center; gap: 6px; }\n.tool .state { width: 12px; text-align: center; }\n.tool[data-state='ok'] .state { color: var(--dci-success); }\n.tool[data-state='failed'] .state { color: var(--dci-danger); }\n.spinner {\n  display: inline-block; width: 10px; height: 10px; border-radius: 50%;\n  border: 2px solid var(--dci-border); border-top-color: var(--dci-accent);\n  animation: dci-spin 0.8s linear infinite;\n}\n.error {\n  padding: 8px 10px; border: 1px solid var(--dci-danger); border-radius: var(--dci-radius);\n  color: var(--dci-fg);\n}\n.error strong { color: var(--dci-danger); display: block; margin-bottom: 2px; }\n.error button, .confirm button, .send {\n  margin-top: 6px; padding: 4px 10px; border-radius: var(--dci-radius);\n  border: 1px solid var(--dci-border); background: var(--dci-bg);\n}\n.stopped { color: var(--dci-muted); font-size: 12px; font-style: italic; }\n\n.new {\n  align-self: center; margin: -36px 0 8px; position: relative; padding: 2px 10px;\n  border: 1px solid var(--dci-border); border-radius: 999px; background: var(--dci-bg);\n  box-shadow: var(--dci-shadow);\n}\n.new[hidden] { display: none; }\n\n.confirm { padding: 8px 12px; border-top: 1px solid var(--dci-border); }\n.confirm:empty { display: none; }\n.confirm p { margin: 0; }\n.confirm label { display: inline-flex; gap: 4px; align-items: center; margin-right: 8px; color: var(--dci-muted); }\n.confirm .primary { background: var(--dci-accent); color: var(--dci-on-accent); border-color: var(--dci-accent); }\n\n.actions { position: relative; display: flex; flex-wrap: wrap; gap: 4px; padding: 8px 12px 0; }\n.actions:empty { display: none; }\n.actions button {\n  padding: 3px 10px; border-radius: 999px; border: 1px solid var(--dci-border);\n  background: var(--dci-bg); white-space: nowrap;\n}\n.actions button:hover:not(:disabled) { border-color: var(--dci-accent); }\n.menu {\n  position: absolute; right: 12px; bottom: 100%; z-index: 1; display: flex; flex-direction: column;\n  gap: 2px; padding: 4px; border: 1px solid var(--dci-border); border-radius: var(--dci-radius);\n  background: var(--dci-bg); box-shadow: var(--dci-shadow);\n}\n.menu[hidden] { display: none; }\n.menu button { border-radius: 4px; border: 0; text-align: left; }\n\n.input { display: flex; align-items: flex-end; gap: 6px; padding: 8px 12px 12px; }\n.input textarea {\n  flex: 1; resize: none; min-height: 34px; max-height: 160px; padding: 7px 10px;\n  font: inherit; color: inherit; background: var(--dci-bg);\n  border: 1px solid var(--dci-border); border-radius: var(--dci-radius);\n}\n.input textarea:focus-visible { outline-offset: 0; border-color: var(--dci-accent); }\n.send {\n  margin: 0; height: 34px; background: var(--dci-accent); color: var(--dci-on-accent);\n  border-color: var(--dci-accent);\n}\n.send.stop { background: var(--dci-bg); color: var(--dci-fg); border-color: var(--dci-border); }\n.sr-only {\n  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;\n  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;\n}\n\n@keyframes dci-spin { to { transform: rotate(360deg); } }\n@keyframes dci-blink { 50% { opacity: 0; } }\n@media (prefers-reduced-motion: reduce) {\n  .spinner, .typing::after { animation: none; }\n  .log { scroll-behavior: auto; }\n}\n";

/** JSON with object keys sorted (recursively), so equal data gives an equal string. */
declare function stableStringify(value: unknown): string;
/** The reserved keys plus any serializable data for the node. */
interface DciAttrValue {
    id?: string;
    type?: string;
    label?: string;
    private?: boolean;
    [data: string]: unknown;
}
/**
 * Build the annotation attribute without hand-writing JSON:
 * `el.setAttribute(...Object.entries(dciAttr({ id, type, label }))[0])`, or
 * spread it in JSX. Keys are sorted, so re-renders don't churn the attribute.
 */
declare function dciAttr<A extends string = 'data-dci'>(value: DciAttrValue, attribute?: A): Record<A, string>;

type MaybePromise<T> = T | Promise<T>;
type HeadersInput = Record<string, string> | Headers;
/** Chat options (`config.chat`). */
interface DciChatConfig {
    /** Render the built-in chat UI. `false` = headless: drive `dci.chat` from your own UI. Default `true`. */
    ui?: boolean;
    /** `'popover'` (anchored to the selection) or `'panel'` (docked). Default `'popover'`. */
    mode?: ChatMode;
    /** Panel side. Default `'right'`. */
    side?: 'left' | 'right';
    /** Popover anchor: the primary node or the whole selection's box. Default `'primary'`. */
    anchor?: AnchorTo;
    /**
     * `'onSelect'` opens shortly after a selection (keeping focus on the page),
     * `'onAction'` opens when a message is sent, `false` never auto-opens.
     * Default `'onSelect'`.
     */
    autoOpen?: 'onSelect' | 'onAction' | false;
    /** Panel: set `--dci-chat-inset` on `<html>` so your layout can make room. Default `false`. */
    pushContent?: boolean;
    /** Initial panel width in px. Default `380`. */
    panelWidth?: number;
    /** Context chips shown before "+N more". Default `6`. */
    maxChips?: number;
    /** Suggested actions shown before the overflow menu. Default `4`. */
    maxActions?: number;
    /** Override any UI text (i18n). */
    strings?: Partial<ChatStrings>;
    /** Replace sections of the default UI. */
    render?: ChatRenderers;
    /** Replace the built-in markdown renderer. Model output is untrusted: sanitize it. */
    renderMarkdown?: RenderMarkdown;
    /** Syntax-highlighting hook for code blocks. */
    highlightCode?: (code: string, lang: string) => Node;
    /** `'turn'` sends only context added since the last message; `'cumulative'` resends all. Default `'turn'`. */
    contextMode?: 'turn' | 'cumulative';
    /** Sending while a reply streams: `'block'` ignores it, `'queue'` waits. Default `'block'`. */
    concurrency?: 'block' | 'queue';
    /** Ask the user before each send: `true`, or decide per request. Default `false`. */
    confirmBeforeSend?: boolean | ((request: DciRequest) => boolean);
}
/** Overlay options (`config.overlay`). */
interface DciOverlayConfig {
    /** `'boxes'` (Shadow DOM layer) or the lightweight `'outline'`. Default `'boxes'`. */
    mode?: OverlayMode;
    /** Which boxes get a name tag. Default `'hover'`. */
    labels?: LabelMode;
}
/** Everything `createDci()` accepts. Only `endpoint` (or `transport`) is required. */
interface DciConfig {
    /** Backend URL that receives `POST` requests and answers with the SSE protocol. */
    endpoint?: string;
    /** Extra request headers, or a (possibly async) function called on every request. */
    headers?: HeadersInput | (() => MaybePromise<HeadersInput>);
    /** Custom `fetch` (auth wrapper, test double). Default: global `fetch`. */
    fetch?: typeof fetch;
    /** Request credentials mode. Default `'same-origin'`. */
    credentials?: RequestCredentials;
    /** Use your own transport instead of `endpoint` (WebSocket, AI SDK adapter, mock). */
    transport?: Transport;
    /** Only nodes inside this element count. Default `document.body`. */
    root?: Element;
    /** Attribute that marks DCI nodes. Default `'data-dci'`. */
    attribute?: string;
    /**
     * Annotate elements that have no DCI attribute, without changing the DOM:
     * return what their `data-dci` value would be (an object or an id), or
     * `null`. Inferred nodes behave like annotated ones (hover, selection,
     * same-type, context); a real attribute always wins. Keep it fast: it runs
     * for many elements during hover and window select (results are cached per
     * gesture). Example: `(el) => el.matches('tr') ? { type: 'row', label: … } : null`.
     */
    infer?: InferAnnotation;
    /** Key that arms DCI. Default `'Alt'` (Option on macOS). */
    modifier?: ModifierKey;
    /** Remap or disable gestures and keys. */
    bindings?: BindingsConfig;
    /** Cap on selected nodes; extra ones fire `selectionlimit`. Default `50`. */
    maxSelection?: number;
    /**
     * Short names for selected nodes, so users can say "Compare A and B": shown
     * as a badge on each selection box and chip, and sent as `marker` on each
     * context node. Assigned in selection order; a new selection starts over.
     * `'letters'` (default: A, B … Z, AA …), `'numbers'` (1, 2, 3 …), a function
     * from the 0-based index to a short unique label, or `false` for none.
     */
    markers?: MarkerSeries | false;
    /** Include each node's ancestor chain in payloads. Default `true`. */
    includeAncestors?: boolean;
    /** `'compact'` ancestors (id/type/label) or `'full'` (with data). Default `'compact'`. */
    ancestorData?: 'compact' | 'full';
    /** Allow selecting unannotated elements (described from visible info). Default `true`. */
    fallback?: boolean;
    /** Max fallback text length. Default `500`. */
    maxTextLength?: number;
    /** Enable text selection (drag → pill, Alt+Click on a range, Alt+Enter). Default `true`. */
    textSelection?: boolean;
    /** Characters of selected text sent per item. Default `2000`. */
    maxTextSelectionLength?: number;
    /** Label for the floating pill that captures a text selection. Default `'Ask about this'`. */
    textSelectionAction?: string;
    /** Drag selects innermost (`'leaf'`) or outermost (`'top'`) nodes. Default `'leaf'`. */
    windowSelectLevel?: 'leaf' | 'top';
    /** Mod+Click on empty space clears the selection. Default `true`. */
    clearOnEmptyClick?: boolean;
    /** Let DCI clicks reach your app's handlers too. Default `false`. */
    passthroughClicks?: boolean;
    /** Gesture modules to attach. Default: all built-ins. */
    gestures?: Gesture[];
    /** Highlight overlay options, or `false` to draw your own from `hover`/`selectionchange`. */
    overlay?: DciOverlayConfig | false;
    /** `'light'`, `'dark'` or `'auto'` (follows the OS). Default `'auto'`. */
    theme?: Theme;
    /** Where the `<dci-root>` UI host is appended. Default `document.body`. */
    container?: Element;
    /** Chat options. */
    chat?: DciChatConfig;
    /** Suggested actions per node `type` (`'*'` for all), or a function of the selection. */
    actions?: ActionsConfig;
    /** Built-in client actions (`highlight`, `select`, `scrollTo`): `true`, `false` or a list. Default `true`. */
    builtinActions?: boolean | BuiltinAction[];
    /** Redact or enrich each request; return `false` to cancel it. */
    beforeSend?: (request: DciRequest) => MaybePromise<DciRequest | false>;
    /** Conversation id handling. Default: a new id per page load. */
    session?: SessionOptions;
    /** Page info sent with each request. Default: `location.href` and `document.title`. */
    page?: () => {
        url: string;
        title: string;
    };
    /** Receives custom `x-…` stream events. */
    onCustomEvent?: (event: DciEvent) => void;
}
/**
 * Defaults, in one place. Merge rules (for `createDci` and `update`): plain
 * objects merge deeply; arrays, functions, elements and `false` replace.
 */
declare const DEFAULTS: {
    readonly attribute: "data-dci";
    readonly modifier: "Alt";
    readonly maxSelection: 50;
    readonly markers: "letters";
    readonly includeAncestors: true;
    readonly ancestorData: "compact";
    readonly fallback: true;
    readonly maxTextLength: 500;
    readonly textSelection: true;
    readonly maxTextSelectionLength: 2000;
    readonly textSelectionAction: "Ask about this";
    readonly windowSelectLevel: "leaf";
    readonly clearOnEmptyClick: true;
    readonly passthroughClicks: false;
    readonly overlay: {
        readonly mode: "boxes";
        readonly labels: "hover";
    };
    readonly theme: "auto";
    readonly builtinActions: true;
    readonly chat: {
        readonly ui: true;
        readonly mode: "popover";
        readonly side: "right";
        readonly anchor: "primary";
        readonly autoOpen: "onSelect";
        readonly pushContent: false;
        readonly panelWidth: 380;
        readonly maxChips: 6;
        readonly maxActions: 4;
        readonly contextMode: "turn";
        readonly concurrency: "block";
        readonly confirmBeforeSend: false;
    };
};
/** Deep-merge `patch` over `base`: plain objects merge, everything else replaces. `undefined` is skipped. */
declare function mergeConfig<T extends object>(base: T, patch: Partial<T>): T;
interface ConfigProblems {
    /** Invalid values: `createDci` throws on these in development. */
    errors: string[];
    /** Likely mistakes (unknown keys): logged in development. */
    warnings: string[];
}
/** Check a config and describe every problem with a fix-it message. */
declare function validateConfig(config: DciConfig): ConfigProblems;

/** A node to act on: the element itself, or its `data-dci` id. */
type DciTarget = Element | string;
interface DciSelectionChange {
    /** The selection as payloads (what the backend would receive). */
    nodes: DciContextNode[];
    elements: Element[];
    added: Element[];
    removed: Element[];
    primary: Element | null;
}
/** Events for `dci.on(name, fn)`. */
interface DciEvents {
    selectionchange: DciSelectionChange;
    selectionlimit: SelectionLimit;
    hover: InteractionEvents['hover'];
    chatopen: undefined;
    chatclose: undefined;
    /** A user message was sent, or an assistant reply finished (done, error or stop). */
    message: ChatMessage;
    actionerror: ActionError;
    sessionchange: SessionChange;
    /** Select mode turned on (`true`) or off (`false`). */
    selectmodechange: boolean;
}
interface DciTextSelectionApi {
    /** The live native selection as a text context node, or `null` when there is none. */
    get(): DciContextNode | null;
    /** Capture the live range as a context item. Returns `false` when there is none. */
    capture(): boolean;
    /** The text items currently selected. */
    items(): DciContextNode[];
    /** Remove one text item (clears its highlight). */
    remove(node: DciContextNode): void;
}
interface DciSelectionApi {
    /** The selection as payloads, in selection order. */
    get(): DciContextNode[];
    elements(): Element[];
    primary(): Element | null;
    set(targets: DciTarget | Iterable<DciTarget>): void;
    add(targets: DciTarget | Iterable<DciTarget>): void;
    remove(targets: DciTarget | Iterable<DciTarget>): void;
    toggle(target: DciTarget): void;
    has(target: DciTarget): boolean;
    clear(): void;
    /** Select every same-type sibling of `node` (default: the primary node). */
    selectSameType(node?: DciTarget | null, options?: SelectSameTypeOptions): Element[];
    /** Same as `get()`. */
    toContext(): DciContextNode[];
}
interface DciChatApi {
    open(): void;
    close(): void;
    /** Send `prompt` (default: the draft). Resolves `false` when nothing was sent. */
    send(prompt?: string, options?: SendOptions): Promise<boolean>;
    stop(): void;
    retry(): Promise<boolean>;
    state(): ChatState;
    subscribe(fn: (state: ChatState) => void): () => void;
    /** The headless controller, for custom UIs. */
    readonly controller: ChatController;
}
interface DciInstance {
    readonly selection: DciSelectionApi;
    readonly chat: DciChatApi;
    /** Text-selection API (spec §9): the live range, capture, items, remove. */
    readonly textSelection: DciTextSelectionApi;
    readonly session: Session;
    /** The resolved config (defaults merged in). */
    readonly config: Readonly<DciConfig>;
    readonly tree: DciTree;
    /** Handle a `client-action` from the backend. Returns an unsubscribe function. */
    onAction(name: string, handler: ActionHandler): () => void;
    on<K extends keyof DciEvents>(type: K, fn: (event: DciEvents[K]) => void): () => void;
    /** Change options at runtime; only the affected parts are rebuilt. */
    update(patch: DciConfig): void;
    /**
     * Turn Select mode on or off: the gestures work without holding the
     * modifier, and taps add to the selection. The way in on touch screens.
     */
    setSelectMode(on: boolean): void;
    isSelectMode(): boolean;
    /** Detach gestures and the chat UI (the selection and conversation are kept). */
    disable(): void;
    enable(): void;
    isEnabled(): boolean;
    /** The exact request the next send would make (after `beforeSend`), or `false`. */
    previewRequest(prompt?: string, options?: SendOptions): Promise<DciRequest | false>;
    destroy(): void;
}
/**
 * One call that wires everything together: parser, tree, selection,
 * gestures, overlay, chat controller and UI, transport, session and client
 * actions. Every piece is also exported on its own for custom setups.
 */
declare function createDci(input: DciConfig): DciInstance;

/**
 * The DCI engine: annotations, the DCI tree, selection gestures, the highlight overlay,
 * the chat UI and controller, transports and `createDci()`.
 *
 * @packageDocumentation
 * @module @samirdamle/dci-core
 */
/** Package version. */
declare const VERSION: string;

export { AUTOSCROLL_EDGE, AUTOSCROLL_SPEED, type ActionContext, type ActionError, type ActionHandler, type ActionRegistry, type ActionRegistryOptions, type ActionsConfig, type AnchorTo, type Anchoring, type AnnotationSource, type ArmedEventMap, type ArmedEventType, BASE_CSS, BUILTIN_ACTIONS, type Bindings, type BindingsConfig, type BuiltinAction, CHAT_CSS, type Candidate, type ChatController, type ChatControllerOptions, type ChatMessage, type ChatMode, type ChatRenderers, type ChatState, type ChatStatus, type ChatStrings, type ChatUi, type ChatUiApi, type ChatUiOptions, type ConfigProblems, type ContextOptions, DCI_UI_ATTRIBUTE, DEFAULTS, DEFAULT_ATTRIBUTE, DEFAULT_BINDINGS, DEFAULT_GESTURES, DEFAULT_KEYBOARD_BINDINGS, DEFAULT_STRINGS, DOUBLE_TAP_MS, DOUBLE_TAP_SLOP, DRAG_THRESHOLD, type DciAttrValue, type DciChatApi, type DciChatConfig, type DciConfig, type DciEvents, type DciInstance, type DciOverlayConfig, type DciSelectionApi, type DciSelectionChange, type DciTarget, type DciTextSelectionApi, type DciTree, type Emitter, type Gesture, type GestureContext, type GestureResult, HOST_TAG, type HoverState, type InferAnnotation, type InputManager, type InputOptions, type InteractionEvents, type InteractionOptions, type Interactions, type KeyboardBindings, LONG_PRESS_MS, LONG_PRESS_SLOP, type LabelMode, type LayerName, type MarkdownOptions, type MarkerSeries, type MarqueeMode, type ModifierKey, OVERLAY_CSS, type Overlay, type OverlayConfig, type OverlayMode, type OverlayOptions, type ParseOptions, type ParsedDci, type Rect, type RenderMarkdown, SELECT_MODE_CLASS, type SSETransportOptions, type SelectSameTypeOptions, type SelectionChange, type SelectionEvents, type SelectionItem, type SelectionLimit, type SelectionOptions, type SelectionStore, type SendOptions, type SerializedTextRange, type Session, type SessionChange, type SessionOptions, type SuggestedAction, TEXT_FLASH_HIGHLIGHT_NAME, TEXT_FLASH_MS, TEXT_HIGHLIGHT_CSS, TEXT_HIGHLIGHT_NAME, TEXT_PILL_CSS, type TextHighlight, type TextHighlightOptions, type TextPill, type TextPillOptions, type TextSelectionItem, type TextSelectionOptions, type TextSelectionPlumbing, type Theme, type ToolStatus, type Transport, type TreeOptions, type UiHost, type UiHostOptions, VERSION, WHEEL_STEP, type Warn, acquireUiHost, anchorFloating, announceGesture, captureTextRange, clickGesture, collectCandidates, contains, createActionRegistry, createAnnouncer, createChatController, createChatUi, createDci, createDciTree, createEmitter, createHoverState, createInputManager, createInteractions, createOutlineOverlay, createOverlay, createSSETransport, createSelectionStore, createSession, createTextHighlight, createTextPill, cssPath, dciAttr, describeNode, deserializeRange, eventTarget, formatMarker, hasModifier, highlightSupported, hitTest, hoverGesture, inRoot, intersects, isDciElement, isEditable, isFromDciUi, isTextItem, isTextSelectionTarget, keyboardGesture, labelFor, letterMarker, longPressGesture, marqueeGesture, marqueeMode, matchesCombo, mergeConfig, nodeName, offsetRect, overlayGesture, parseDciAttribute, randomId, rangeContainsPoint, rangeContainsTarget, readDci, rectFromPoints, refreshInferred, renderInline, renderMarkdown, resolveActions, resolveBindings, resolveCssPath, resolveStrings, resolveTarget, safeUrl, sameTypeGesture, sameTypeNodes, selectModeGesture, selectSameType, serializeRange, stableStringify, textNodeKey, textPillGesture, textPointerGesture, toContextNode, toTextSelectionItem, truncateText, unionRect, validateConfig, validateTextRange, wheelGesture, wheelPixels };
