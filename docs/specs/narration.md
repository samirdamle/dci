# Multimodal Narration Specification (v1)

> **Status:** Draft specification, agreed in `/grill-with-docs` (Rounds 1–3).
> **Glossary:** [CONTEXT.md](../../CONTEXT.md)
> **ADRs:**
>
> - [0001-tinyasr-single-threaded-wasm.md](../adr/0001-tinyasr-single-threaded-wasm.md)
> - [0002-hybrid-timeline-protocol-v1.md](../adr/0002-hybrid-timeline-protocol-v1.md)
> - [0003-separate-dci-narrate-package.md](../adr/0003-separate-dci-narrate-package.md)

## 1. Vision & Goals

Users should converse with an AI agent the same way they explain something at a whiteboard: point at elements, select items, circle or draw arrows, and talk at the same time.

**v1 goals:**

1. Record microphone speech locally using TinyASR WASM (~30–38 MiB language pack) behind a pluggable **STT Adapter**.
2. Capture **Word Timestamps**, **Pointer Dwells**, **Selections**, and auto-classified **Ink Marks** on a single monotonic clock.
3. Align words to DCI Nodes with an asymmetric window (`[-800ms, +300ms]`) so deictic words ("this", "these", "here") bind to exact IDs.
4. Send a backward-compatible `narration` field inside `PROTOCOL_VERSION = 1`, plus an optional redacted **Keyframe Snapshot** when ink marks exist.
5. Keep `@samirdamle/dci-core` (≤ 40 KB gzip) and `@samirdamle/dci-react` (≤ 2 KB gzip) untouched.
6. Enforce DCI's **Private Node** rules across pointer tracking, hit-testing, timeline payloads, and snapshots.

**Non-goals (v1):**

- Full-duplex live voice / TTS responses / barge-in.
- Scroll/viewport tracking during a single narration.
- Automatic language switching via `tinylid`.
- Raw PCM audio upload or persistent audio storage.
- Browser extension (`apps/extension`) integration (follow-up after `apps/demo`).
- Multi-threaded WASM requiring `COOP`/`COEP`.

## 2. Package & Module Layout

| Package / Path                                                 | Responsibility                                                                                                                                                                 |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/protocol`                                            | Additive `DciNarration` types and optional validation on `DciRequest.narration` (`PROTOCOL_VERSION = 1`).                                                                      |
| `packages/server`                                              | `formatNarrationForPrompt(narration, context, options)` in XML, JSON, and Markdown.                                                                                            |
| `packages/narrate` (`@samirdamle/dci-narrate`)                 | Framework-agnostic narration engine, TinyASR worker adapter, audio pipeline, ink overlay, stroke classifier, hit-tester, aligner, snapshot redactor, floating bar + review UI. |
| `packages/narrate/src/react` (`@samirdamle/dci-narrate/react`) | Thin React bindings (`useNarration`, `<DciNarrationBar />`).                                                                                                                   |
| `apps/demo`                                                    | End-to-end demo wired to mock mode and Claude backend (including multimodal snapshot handling when vision is enabled).                                                         |

### Size budgets

Add entries to `.size-limit.json` once `packages/narrate` is scaffolded:

- `@samirdamle/dci-narrate` (without TinyASR WASM binary or model weights): target ≤ 20 KB gzipped.
- `@samirdamle/dci-narrate/react` (ignoring core and react): target ≤ 2 KB gzipped.
- Existing `dci-protocol`, `dci-core`, `dci-react`, and `dci-server` budgets MUST NOT regress.

## 3. Wire Protocol (`PROTOCOL_VERSION = 1`, Additive)

All existing `DciRequest` fields stay unchanged. Add optional `narration?: DciNarration`:

```ts
export interface DciNarrationNodeRef {
  /** Short key referenced by timeline events (reuses `marker` such as `"A"`, or `"n1"`, `"n2"`). */
  ref: string;
  /** Index into `DciRequest.context` for the full `DciContextNode` payload. */
  contextIndex: number;
  /** Optional bounding box in viewport CSS pixels at capture time (`[x, y, w, h]`). */
  rect?: [number, number, number, number];
}

export interface DciNarrationWord {
  text: string;
  startMs: number;
  endMs: number;
  /** Optional confidence score in [0, 1] when the STT Adapter supplies it. */
  confidence?: number;
  /** Node References active within the alignment window `[-800ms, +300ms]`. */
  refs?: string[];
  /** Ink Mark IDs drawn or active within the alignment window. */
  markIds?: string[];
}

export type DciInkKind = 'circle' | 'lasso' | 'arrow' | 'line' | 'underline' | 'freehand';

export interface DciInkMark {
  id: string;
  kind: DciInkKind;
  startMs: number;
  endMs: number;
  /** Normalized viewport coordinates `[x, y]` in `[0, 1]` rounded to 3 decimals, simplified (RDP). */
  points: Array<[number, number]>;
  /** Bounding box in normalized viewport coordinates `[x, y, w, h]`. */
  bbox: [number, number, number, number];
  /** Target Node References hit by this mark (for `circle`, `lasso`, `line`, `underline`). */
  refs?: string[];
  /** Arrow endpoints when `kind === 'arrow'`. */
  fromRef?: string;
  toRef?: string;
}

export interface DciNarrationPointerEvent {
  kind: 'dwell' | 'select' | 'deselect';
  timeMs: number;
  endMs?: number;
  ref: string;
}

export interface DciKeyframeSnapshot {
  id: string;
  timeMs: number;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml';
  /** Base64-encoded image bytes (without data URL prefix), redacted before encoding. */
  data: string;
  width: number;
  height: number;
  source: 'dom' | 'wireframe';
  /** Number of private/password regions masked in this snapshot. */
  redactedCount: number;
}

export interface DciNarration {
  version: 1;
  durationMs: number;
  language: string;
  /** Provider identifier, e.g. `'tinyasr-wasm'`, `'web-speech'`, or custom adapter id. */
  sttProvider: string;
  /** Alignment window used on the client (`[lookbackMs, lookaheadMs]`, default `[800, 300]`). */
  alignWindowMs: [number, number];
  /** Deduplicated map from `ref` into `DciRequest.context`. */
  nodes: DciNarrationNodeRef[];
  words: DciNarrationWord[];
  pointer: DciNarrationPointerEvent[];
  marks: DciInkMark[];
  /** Present only when ink marks exist or the app explicitly enables vision snapshots. */
  snapshots?: DciKeyframeSnapshot[];
}
```

### Protocol validation rules (`packages/protocol/src/validate.ts`)

When `request.narration` is present:

- Must be an object with `version === 1`, finite non-negative `durationMs`, string `language`, string `sttProvider`, and 2-number tuple `alignWindowMs`.
- `nodes`, `words`, `pointer`, and `marks` must be arrays.
- Every `node.contextIndex` must be an integer within `[0, request.context.length - 1]`.
- Optional `snapshots` must be an array of objects with allowed `mimeType`, non-empty `data`, positive `width`/`height`, `source` in `['dom', 'wireframe']`, and non-negative integer `redactedCount`.
- Existing requests without `narration` continue to pass unchanged.

## 4. Client Runtime Architecture (`@samirdamle/dci-narrate`)

### 4.1 Controller state machine

States: `idle` → `loading-model` → `recording` → `transcribing` → `review` → `sending` → `idle` (plus `error` with recoverable message).

- **Activation:** Supports both toggle mode (default: click mic or press hotkey to start, click or press hotkey again or hit VAD silence/maxDuration to stop) and push-to-talk mode (hold button/key to record, release to stop).
- **Input mode inside `recording`:**
  - `point` (default): Normal page clicks and `Alt+Click` DCI selection pass through untouched. Pointer dwell events are recorded.
  - `draw` (toggle button or hotkey `D`): Pointer drags draw **Ink Marks** on the Shadow DOM canvas. Stylus (`pointerType === 'pen'`) or a configurable `drawModifier` key draws transiently even in `point` mode.
- **Review step (`autoSend: false` default):** Displays editable transcript text, aligned Node Reference chips (clickable to inspect or remove), tiny ink/snapshot thumbnail, and `Send` / `Continue` / `Cancel` controls. When `autoSend: true`, skips `review` unless the transcript is empty.
- **Ink lifecycle:** Undo removes the latest mark. Clear removes all marks. After successful send (or cancel), ink clears automatically.

### 4.2 STT Adapter & TinyASR Worker

```ts
export interface SttLoadProgress {
  phase: 'downloading' | 'caching' | 'initializing' | 'ready';
  loadedBytes?: number;
  totalBytes?: number;
}

export interface SttTranscriptChunk {
  text: string;
  isFinal: boolean;
  words: Array<{ text: string; startMs: number; endMs: number; confidence?: number }>;
}

export interface SttAdapter {
  readonly id: string;
  load(options?: {
    onProgress?: (p: SttLoadProgress) => void;
    signal?: AbortSignal;
  }): Promise<void>;
  startStream(options: { language: string; sampleRate: number }): Promise<void>;
  pushPcm(chunk: Float32Array, offsetMs: number): void;
  finishStream(): Promise<SttTranscriptChunk>;
  abort(): void;
  dispose(): void;
}
```

**TinyASR adapter (`createTinyAsrAdapter`):**

- Runs single-threaded WASM inside a dedicated Web Worker (no `COOP`/`COEP` headers required; see ADR 0001).
- Detects Relaxed SIMD via `WebAssembly.validate()` and falls back to baseline SIMD128 WASM.
- Downloads language pack lazily on first narration click (default language `'en'`, configurable `modelBaseUrl`).
- Caches downloaded weights in OPFS (with IndexedDB fallback).
- Captures mic audio via `AudioWorklet`, resamples to 16 kHz mono `Float32Array` PCM, and posts chunks to the worker.
- Enforces `maxDurationMs` (default `120_000` ms) with a visible countdown warning at `maxDurationMs - 15_000` ms.
- Discards raw PCM buffers immediately after `finishStream()` or `abort()`.

**Fallback adapter (`createWebSpeechAdapter`):**

- Optional browser `SpeechRecognition` fallback when TinyASR download fails or device is offline without cache.
- Produces approximate word timestamps (interpolated evenly over each utterance segment) and flags `sttProvider: 'web-speech'`.

### 4.3 Pointer Dwell Tracker

- Listens passively to `pointermove` during `recording`.
- Resolves the element under cursor to the nearest non-private DCI Node (or fallback node when `fallback: true`).
- Emits a `dwell` event only after the cursor stays on the same target for ≥ `dwellThresholdMs` (default `250` ms).
- Records `endMs` when the cursor leaves or recording ends.
- Also subscribes to DCI's `SelectionStore` to emit `select` and `deselect` events with monotonic `timeMs`.

### 4.4 Ink Overlay, Stroke Classifier & Hit-Tester

- Renders an SVG/Canvas layer inside DCI's Shadow DOM overlay (`pointer-events: none` in `point` mode, `pointer-events: auto` in `draw` mode).
- Simplifies raw pointer samples using Ramer-Douglas-Peucker (`epsilon` tuned for normalized viewport coordinates) to cap payload size.
- Auto-classifies completed strokes deterministically (pure function, zero ML dependency):
  - `circle` / `lasso`: closed or nearly closed loop (start-to-end distance < threshold × perimeter). Circle if bounding-box aspect ratio and radial variance fit a circle/ellipse; otherwise `lasso`.
  - `arrow`: open stroke with a sharp directional hook/chevron at the end, or explicit quick-arrow gesture (straight shaft + short reverse turn).
  - `underline`: mostly horizontal open stroke with low vertical variance near text height.
  - `line`: mostly straight open stroke.
  - `freehand`: fallback for all other shapes.
- Geometric hit-testing reuses `hitTest()` semantics from `packages/core/src/geometry.ts`:
  - `circle` / `lasso`: nodes contained inside (or intersecting if none fully contained) the stroke polygon/box, respecting `windowSelectLevel`.
  - `arrow`: `fromRef` = nearest non-private node at start point, `toRef` = nearest non-private node at end point.
  - `line` / `underline`: non-private nodes intersected along the stroke path.
- Deduplicates every referenced DCI Node into `DciRequest.context` (preserving existing selection markers `A`, `B`, …) and assigns short keys (`n1`, `n2`, …) for newly pointed/circled nodes not already selected.

### 4.5 Temporal Aligner

Pure function `alignTimeline({ words, pointer, marks, windowMs: [800, 300] })`:

- For each word `[w.startMs, w.endMs]`, expands the match window to `[w.startMs - lookbackMs, w.endMs + lookaheadMs]`.
- Attaches `refs` from any `dwell` or `select` event overlapping the expanded window, and any `mark` active in that window.
- Attaches `markIds` from overlapping `marks`.
- Preserves deterministic ordering by time and removes duplicate refs per word.

### 4.6 Snapshot Capture & Privacy Redaction

- Snapshot capture runs **only** when `marks.length > 0` or `snapshotMode === 'always'` (never when `snapshotMode === 'never'`).
- Never calls `navigator.mediaDevices.getDisplayMedia()` by default.
- Accepts a pluggable `captureDom?: (options: { redactRects: Rect[] }) => Promise<Blob | string>` hook so host apps can supply `modern-screenshot` or `html-to-image` without hard-bundling it.
- Before encoding, collects bounding rects of every element matching:
  - `private: true` DCI Nodes (and their descendants)
  - `input[type="password"]`
  - Optional app-supplied `redactSelectors`
- Masks every collected rect with a solid opaque rectangle and increments `redactedCount`.
- When no `captureDom` hook is configured (or if it throws due to tainted canvas/CORS), generates a schematic wireframe SVG (`source: 'wireframe'`) containing only non-private DCI Node bounding boxes, labels/markers, and the user's Ink Marks.

## 5. Server Formatting (`@samirdamle/dci-server`)

Add `formatNarrationForPrompt(narration, context, { style = 'xml' })`:

- **XML (default):** `<narration duration_ms="..." language="..." provider="...">` with `<transcript>` (words with inline `[refs=...]` annotations only where refs change), `<pointer_events>`, `<ink_marks>`, and `<snapshot_meta>` note (never dumps raw base64 into text prompts).
- **Markdown:** Human-readable bulleted timeline with bold node refs and arrow summaries (`Deal A -> Closed Won`).
- **JSON:** Compact object omitting raw snapshot base64 bytes (servers pass image buffers separately to vision model APIs).

`formatContextForPrompt` remains unchanged for backward compatibility.

## 6. Privacy, Security & Safety Invariants

1. **Private Nodes are absolute:** Never emit pointer dwells, selections, hit-test bindings, or wireframe boxes for `private: true` nodes or their descendants.
2. **Passwords are never read:** Password inputs are always masked in DOM snapshots and never captured as fallback nodes.
3. **Raw audio never leaves the device:** PCM buffers are cleared from memory right after transcription finishes or aborts.
4. **`beforeSend` receives the full request** (including `narration` and `snapshots`) and may redact, strip snapshots, or cancel the send.
5. **Untrusted text:** Transcripts and labels are escaped in XML/Markdown formatters and rendered as text nodes (never `innerHTML`) in the review bar.
6. **CSP note:** Document the exact `worker-src` / `wasm-unsafe-eval` / `connect-src` directives required when apps enforce strict Content Security Policy.
7. **Payload limits:** Default caps: `maxDurationMs: 120_000`, `maxMarks: 32`, `maxPointsPerMark: 128`, `maxSnapshotBytes: 1_500_000`.

## 7. Accessibility & Keyboard Shortcuts

- Toggle narration: configurable hotkey (default `Alt+Shift+V`).
- Push-to-talk: optional hold key/button.
- Toggle `Point` / `Draw`: `D` (active only while narration is running and focus is not in a text input).
- Undo last mark: `Ctrl/Cmd+Z` (active only while narration is running with marks present).
- Cancel narration / close review: `Esc`.
- Status announcements (`Loading speech model`, `Recording`, `Transcribing`, `Ready to review`) emitted via `aria-live="polite"`.
- Respect `prefers-reduced-motion` for recording pulse and ink transitions.

## 8. Failure Modes & Fallbacks

| Failure                                              | Behavior                                                                      |
| ---------------------------------------------------- | ----------------------------------------------------------------------------- |
| Microphone permission denied                         | Show inline actionable error and leave chat composer ready for text.          |
| TinyASR model download fails / offline without cache | Surface retry button and offer optional Web Speech API or text fallback.      |
| Relaxed SIMD unsupported                             | Automatically load baseline SIMD128 WASM build.                               |
| Web Worker crashes                                   | Terminate worker, reset state to `error`, discard PCM, allow restart.         |
| `maxDurationMs` reached                              | Auto-stop recording cleanly and proceed to `transcribing` → `review`.         |
| `captureDom` throws (CORS/tainted canvas)            | Fall back to schematic wireframe snapshot and log dev warning.                |
| Empty transcript after recording                     | Do not auto-send; keep ink marks available for retry or manual prompt typing. |

## 9. Implementation Milestones & TDD Plan

Every milestone follows TDD and targets **≥ 80% line/branch coverage** on deterministic unit and integration tests.

| Milestone                       | Scope                                                                                                                                                                                                                        | Verification                                                                                                                        |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **M0 — TinyASR Spike**          | Verify exact `dkaraush/tinyasr` WASM release artifact URL, JS wrapper API, SIMD/Relaxed SIMD loading, and OPFS caching in Chromium without `COOP`/`COEP`.                                                                    | Minimal runnable spike report + pinned artifact checksums.                                                                          |
| **M1 — Protocol & Server**      | Add `DciNarration` types + validation in `packages/protocol`; add `formatNarrationForPrompt()` in `packages/server`.                                                                                                         | Unit tests (valid/invalid schemas, backward compat, XML/Markdown/JSON escaping).                                                    |
| **M2 — Pure Narration Engine**  | Scaffold `packages/narrate`. Implement RDP simplifier, stroke classifier (`circle`, `lasso`, `arrow`, `line`, `underline`), geometric hit-tester, dwell tracker, temporal aligner (`[-800, +300]`), and `private` redaction. | Deterministic unit tests using synthetic strokes, clocks, and DOM fixtures.                                                         |
| **M3 — Audio & STT Adapters**   | Implement `SttAdapter`, `createFakeSttAdapter` (for tests), `createTinyAsrAdapter` (worker + OPFS/IDB cache + SIMD probe), and optional `createWebSpeechAdapter`.                                                            | Unit tests with fake worker/cache + integration test for lifecycle and PCM disposal.                                                |
| **M4 — Overlay, Bar & React**   | Shadow DOM ink canvas, `Point`/`Draw` toggle, floating narration bar, review draft editor, wireframe snapshot renderer, `captureDom` hook, and `@samirdamle/dci-narrate/react`.                                              | Component/controller tests + keyboard/a11y tests + `.size-limit.json` check.                                                        |
| **M5 — Demo Integration & E2E** | Integrate `@samirdamle/dci-narrate` into `apps/demo` (mock mode + Claude backend with optional vision snapshot forwarding).                                                                                                  | Playwright E2E covering record (fake STT) → dwell → draw circle/arrow → review → send → streamed reply + `private` redaction check. |

## 10. Open Verification Items (M0 Spike)

Before writing M3 production code, verify against the live `dkaraush/tinyasr` release artifacts:

1. Exact WASM binary filenames (`tinyasr-relaxed.wasm` / baseline) and JS binding exports.
2. Exact Hugging Face / CDN URLs and CORS headers for `en` language pack (~30–38 MiB) plus SHA-256 checksums.
3. Exact AudioWorklet chunk size and PCM format expected by the WASM streaming API.
4. Actual cold-start download and real-time factor on a mid-tier laptop in Chromium, Firefox, and Safari.
