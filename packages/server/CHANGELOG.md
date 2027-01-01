# @samirdamle/dci-server

## 1.2.0

### Minor Changes

- [#155](https://github.com/samirdamle/dci/pull/155) [`e908690`](https://github.com/samirdamle/dci/commit/e908690c3f7726a1f18839fe4b4c275bbcf6d02b) Thanks [@samirdamle](https://github.com/samirdamle)! - Add additive multimodal narration types and validation (`DciNarration`) inside protocol v1, and add `formatNarrationForPrompt()` for XML, Markdown, and JSON prompt formatting.

### Patch Changes

- Updated dependencies [[`e908690`](https://github.com/samirdamle/dci/commit/e908690c3f7726a1f18839fe4b4c275bbcf6d02b)]:
  - @samirdamle/dci-protocol@1.2.0

## 1.1.0

### Minor Changes

- [#102](https://github.com/samirdamle/dci/pull/102) [`879f4a3`](https://github.com/samirdamle/dci/commit/879f4a313ccefafba29680fc791e2fb6283d6bcb) Thanks [@samirdamle](https://github.com/samirdamle)! - Selection markers: each selected node gets a short marker (A, B, C… by default) shown as a badge on the top-left corner of its selection box and on its chat chip, so users can say "Compare A and B".

  - **Protocol:** context nodes carry an optional `marker`.
  - **Server:** `formatContextForPrompt` includes markers and explains them to the model.
  - **Core:** a new `markers` option: `'letters'` (default), `'numbers'`, a custom `(index) => string` series, or `false`. Markers follow selection order, are kept while a node stays selected, and start over with a new selection. A new theme token, `--dci-on-selected`, colours the badge text. `SelectionStore` gains `marker(el)`.

- [#115](https://github.com/samirdamle/dci/pull/115) [`3a73148`](https://github.com/samirdamle/dci/commit/3a731482311478ba8ca27fa65891e1ffa5328d71) Thanks [@samirdamle](https://github.com/samirdamle)! - Select text, not just elements, and ask about exactly those words. Drag over prose and capture the range as a first-class context item: it gets a marker (A, B, C…), counts toward the same selection limits as element selections, and travels as a `source: 'text'` context node with the excerpt and its serialized range endpoints.

  - **Protocol:** `DciContextNode` gains an optional `text` (`DciTextInfo`: excerpt, truncation flag, start/end endpoints) and `source: 'text'`; `validateRequest` accepts it and rejects a text node with a missing or malformed `text` object.
  - **Server:** `formatContextForPrompt` renders a text item as a quoted block (XML gets a `<text>` child, Markdown the `Selected text A ("…" in <path>):` block with a `> excerpt` quote), surfaces truncation, and never includes the serialized range endpoints.
  - **Core:** a new `text-selection` module (`captureTextRange`, `serializeRange` / `deserializeRange`, `validateTextRange`, `textNodeKey`) plus a unified selection store — `textItems()`, `items()`, `addText()` / `removeText()` / `hasText()` / `markerForText()`, mixed markers across kinds, and pruning of ranges that no longer resolve or match. New options: `textSelection` (default `true`), `maxTextSelectionLength` (default `2000`), `textSelectionAction` (default `'Ask about this'`), and `bindings.textSelect` (default `'Alt+Enter'`).

### Patch Changes

- [#86](https://github.com/samirdamle/dci/pull/86) [`4d1052d`](https://github.com/samirdamle/dci/commit/4d1052de977e9bc64543662aa7ed2a3c8af089fb) Thanks [@samirdamle](https://github.com/samirdamle)! - The README example marks where to call your model, with a placeholder `callModel()` that streams a canned reply until you wire one up.

- [#84](https://github.com/samirdamle/dci/pull/84) [`111922f`](https://github.com/samirdamle/dci/commit/111922fdafa60520df12a3b18aa3bb0497693879) Thanks [@samirdamle](https://github.com/samirdamle)! - `VERSION` is typed as `string` instead of a literal type, so it no longer changes the type
  declarations on every release.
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
