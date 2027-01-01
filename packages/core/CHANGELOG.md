# @samirdamle/dci-core

## 1.2.0

### Patch Changes

- [#146](https://github.com/samirdamle/dci/pull/146) [`c95ad58`](https://github.com/samirdamle/dci/commit/c95ad58280958084f726e83dd9c005c90de97821) Thanks [@samirdamle](https://github.com/samirdamle)! - Lazy-register the text pill's window `pointerup`/`pointercancel` press-end listeners on press start and remove them when the press ends, restoring the documented idle listener set (the idle registrations broke the nightly runtime perf budget). Press-end behaviour is unchanged for pointer, mouse, and pill-touch presses.
- Updated dependencies [[`e908690`](https://github.com/samirdamle/dci/commit/e908690c3f7726a1f18839fe4b4c275bbcf6d02b)]:
  - @samirdamle/dci-protocol@1.2.0

## 1.1.0

### Minor Changes

- [#99](https://github.com/samirdamle/dci/pull/99) [`650a24e`](https://github.com/samirdamle/dci/commit/650a24e0f4e3a8714f98748805106824a0451450) Thanks [@samirdamle](https://github.com/samirdamle)! - Add the `infer` option: a function `(el) => annotation | null` that gives elements without `data-dci` an annotation, so pages without annotations (or with only a few) still get structure. Real annotations always win, inferred nodes are sent as `source: 'annotated'`, and DCI's own UI is never inferred. Call `refreshInferred()` after the page changes if you need fresh results before the next arm or send.

- [#102](https://github.com/samirdamle/dci/pull/102) [`879f4a3`](https://github.com/samirdamle/dci/commit/879f4a313ccefafba29680fc791e2fb6283d6bcb) Thanks [@samirdamle](https://github.com/samirdamle)! - Selection markers: each selected node gets a short marker (A, B, C… by default) shown as a badge on the top-left corner of its selection box and on its chat chip, so users can say "Compare A and B".

  - **Protocol:** context nodes carry an optional `marker`.
  - **Server:** `formatContextForPrompt` includes markers and explains them to the model.
  - **Core:** a new `markers` option: `'letters'` (default), `'numbers'`, a custom `(index) => string` series, or `false`. Markers follow selection order, are kept while a node stays selected, and start over with a new selection. A new theme token, `--dci-on-selected`, colours the badge text. `SelectionStore` gains `marker(el)`.

- [#115](https://github.com/samirdamle/dci/pull/115) [`3a73148`](https://github.com/samirdamle/dci/commit/3a731482311478ba8ca27fa65891e1ffa5328d71) Thanks [@samirdamle](https://github.com/samirdamle)! - Select text, not just elements, and ask about exactly those words. Drag over prose and capture the range as a first-class context item: it gets a marker (A, B, C…), counts toward the same selection limits as element selections, and travels as a `source: 'text'` context node with the excerpt and its serialized range endpoints.

  - **Protocol:** `DciContextNode` gains an optional `text` (`DciTextInfo`: excerpt, truncation flag, start/end endpoints) and `source: 'text'`; `validateRequest` accepts it and rejects a text node with a missing or malformed `text` object.
  - **Server:** `formatContextForPrompt` renders a text item as a quoted block (XML gets a `<text>` child, Markdown the `Selected text A ("…" in <path>):` block with a `> excerpt` quote), surfaces truncation, and never includes the serialized range endpoints.
  - **Core:** a new `text-selection` module (`captureTextRange`, `serializeRange` / `deserializeRange`, `validateTextRange`, `textNodeKey`) plus a unified selection store — `textItems()`, `items()`, `addText()` / `removeText()` / `hasText()` / `markerForText()`, mixed markers across kinds, and pruning of ranges that no longer resolve or match. New options: `textSelection` (default `true`), `maxTextSelectionLength` (default `2000`), `textSelectionAction` (default `'Ask about this'`), and `bindings.textSelect` (default `'Alt+Enter'`).

- [#106](https://github.com/samirdamle/dci/pull/106) [`558231f`](https://github.com/samirdamle/dci/commit/558231fae4886334ee3fbcb5a9eb85afa9fdf6bc) Thanks [@samirdamle](https://github.com/samirdamle)! - Select mode for touch screens. `dci.setSelectMode(true)` keeps the gestures armed without the modifier: a tap toggles a node, a drag window-selects (adding), and a double tap selects all of the same type. A long press on an annotated node turns it on and selects that node (`bindings.longPress`, default `true`). New: `dci.isSelectMode()`, the `selectmodechange` event, `InputManager.setLocked()`, and `useSelectMode()` in React.

### Patch Changes

- [#109](https://github.com/samirdamle/dci/pull/109) [`181d297`](https://github.com/samirdamle/dci/commit/181d297ca120a250c2fdc9299a29d3fc11f0f9fd) Thanks [@samirdamle](https://github.com/samirdamle)! - README: the tagline is now "Point and select. Don’t describe."

- [#87](https://github.com/samirdamle/dci/pull/87) [`cd6bea9`](https://github.com/samirdamle/dci/commit/cd6bea93cdb3160fe23311df7917f3c1e3da49fc) Thanks [@samirdamle](https://github.com/samirdamle)! - Cross-browser fixes found by the nightly Firefox and WebKit runs:

  - Window select applies the box where the pointer was released. It used the last per-frame preview, so a fast drag released before the next frame could select nothing (seen in WebKit on Linux).
  - The chat popover shrinks to the space on the side it flips to when it doesn't fit above or below its targets, instead of shifting over them or off screen.

- [#97](https://github.com/samirdamle/dci/pull/97) [`851c47c`](https://github.com/samirdamle/dci/commit/851c47c167d2ff97d6bfceb413e8ad1361f642da) Thanks [@samirdamle](https://github.com/samirdamle)! - Groundwork for the DCI browser extension:

  - DCI runs in browser-extension content scripts, where `customElements` is `null`; its `<dci-root>` host now works without a custom element registry.
  - Chips for unannotated (fallback) nodes are named by what the user sees (ARIA label, alt text, title or the first 40 characters of text) instead of the tag name.

- [#140](https://github.com/samirdamle/dci/pull/140) [`d7c2d02`](https://github.com/samirdamle/dci/commit/d7c2d023c6ce91059d5c364c0fcd1b0e67df2209) Thanks [@samirdamle](https://github.com/samirdamle)! - Preserve the shown text selection snapshot across pill presses so tapping **Ask about this** on iOS Safari still adds the text item and opens the chat even when the browser collapses `window.getSelection()` before `click`.

- [#103](https://github.com/samirdamle/dci/pull/103) [`161687f`](https://github.com/samirdamle/dci/commit/161687fd422075d1cb5800cb60c62c8ea232edc0) Thanks [@samirdamle](https://github.com/samirdamle)! - Selection markers in the chat: the title shows the selection's markers ("Ask about [A] [B]"), and each chip's marker now sits inside its chip. Before, the overlay's badge style also applied to chat chips, pinning their marker to the chat's top-left corner. New string: `titleMarkers` (default "Ask about").

- [#139](https://github.com/samirdamle/dci/pull/139) [`7a56c16`](https://github.com/samirdamle/dci/commit/7a56c1608400410fbeaa111718b57b01265b48c5) Thanks [@samirdamle](https://github.com/samirdamle)! - Disable `longPress` by default (`bindings.longPress: false`) so mobile long-press stays free for native text selection when Select mode is off (opt in with `bindings: { longPress: true }`), and reset `text-pill` press tracking on `pointerup` and `pointercancel` so the **Ask about this** pill appears after touch selection.

- [#84](https://github.com/samirdamle/dci/pull/84) [`111922f`](https://github.com/samirdamle/dci/commit/111922fdafa60520df12a3b18aa3bb0497693879) Thanks [@samirdamle](https://github.com/samirdamle)! - `VERSION` is typed as `string` instead of a literal type, so it no longer changes the type
  declarations on every release.

- [#132](https://github.com/samirdamle/dci/pull/132) [`67b4acc`](https://github.com/samirdamle/dci/commit/67b4accc58b1b30c9884dc1cf4f2069fa93dfd89) Thanks [@samirdamle](https://github.com/samirdamle)! - Double-tap to select every node of the same type now works in WebKit (Safari). WebKit swallows the clicks of a rapid double-tap (it claims the pair for double-tap zoom), so the click-based detector never saw it and the double tap did nothing; DCI now detects it on the second tap's pointerup.
- Updated dependencies [[`879f4a3`](https://github.com/samirdamle/dci/commit/879f4a313ccefafba29680fc791e2fb6283d6bcb), [`3a73148`](https://github.com/samirdamle/dci/commit/3a731482311478ba8ca27fa65891e1ffa5328d71), [`111922f`](https://github.com/samirdamle/dci/commit/111922fdafa60520df12a3b18aa3bb0497693879)]:
  - @samirdamle/dci-protocol@1.1.0

## 1.0.0

### Major Changes

- [#82](https://github.com/samirdamle/dci/pull/82) [`a061084`](https://github.com/samirdamle/dci/commit/a061084a35b8d15fcac199fc1bdd28e05b3a47c5) Thanks [@samirdamle](https://github.com/samirdamle)! - First stable release. Users select parts of your app with Alt+Click, drag or the keyboard, and
  ask an AI about exactly those things: the backend receives structured, developer-controlled
  context (ids, types, data, ancestors) instead of a description.

  - `@samirdamle/dci-core`: `createDci()` with annotations (`data-dci`), every selection gesture, the Shadow
    DOM highlight overlay, the chat UI (popover or panel) and its headless controller, the SSE
    transport, client actions, and runtime `update()`.
  - `@samirdamle/dci-react`: `DciProvider`, `useSelection`, `useChat`, `useDciAction`, `<DciChat>` and the
    `dci()` annotation helper.
  - `@samirdamle/dci-server`: `dciHandler` for Web-standard runtimes, `toNodeHandler` for Node and Express, and
    `formatContextForPrompt`.
  - `@samirdamle/dci-protocol`: the v1 wire protocol's types, validation, and SSE encoder and decoder.

### Patch Changes

- Updated dependencies [[`a061084`](https://github.com/samirdamle/dci/commit/a061084a35b8d15fcac199fc1bdd28e05b3a47c5)]:
  - @samirdamle/dci-protocol@1.0.0
