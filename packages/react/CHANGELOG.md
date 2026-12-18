# @samirdamle/dci-react

## 1.1.1

### Patch Changes

- Updated dependencies [[`c95ad58`](https://github.com/samirdamle/dci/commit/c95ad58280958084f726e83dd9c005c90de97821)]:
  - @samirdamle/dci-core@1.1.1

## 1.1.0

### Minor Changes

- [#106](https://github.com/samirdamle/dci/pull/106) [`558231f`](https://github.com/samirdamle/dci/commit/558231fae4886334ee3fbcb5a9eb85afa9fdf6bc) Thanks [@samirdamle](https://github.com/samirdamle)! - Select mode for touch screens. `dci.setSelectMode(true)` keeps the gestures armed without the modifier: a tap toggles a node, a drag window-selects (adding), and a double tap selects all of the same type. A long press on an annotated node turns it on and selects that node (`bindings.longPress`, default `true`). New: `dci.isSelectMode()`, the `selectmodechange` event, `InputManager.setLocked()`, and `useSelectMode()` in React.

### Patch Changes

- [#84](https://github.com/samirdamle/dci/pull/84) [`111922f`](https://github.com/samirdamle/dci/commit/111922fdafa60520df12a3b18aa3bb0497693879) Thanks [@samirdamle](https://github.com/samirdamle)! - `VERSION` is typed as `string` instead of a literal type, so it no longer changes the type
  declarations on every release.
- Updated dependencies [[`181d297`](https://github.com/samirdamle/dci/commit/181d297ca120a250c2fdc9299a29d3fc11f0f9fd), [`cd6bea9`](https://github.com/samirdamle/dci/commit/cd6bea93cdb3160fe23311df7917f3c1e3da49fc), [`851c47c`](https://github.com/samirdamle/dci/commit/851c47c167d2ff97d6bfceb413e8ad1361f642da), [`650a24e`](https://github.com/samirdamle/dci/commit/650a24e0f4e3a8714f98748805106824a0451450), [`d7c2d02`](https://github.com/samirdamle/dci/commit/d7c2d023c6ce91059d5c364c0fcd1b0e67df2209), [`161687f`](https://github.com/samirdamle/dci/commit/161687fd422075d1cb5800cb60c62c8ea232edc0), [`7a56c16`](https://github.com/samirdamle/dci/commit/7a56c1608400410fbeaa111718b57b01265b48c5), [`879f4a3`](https://github.com/samirdamle/dci/commit/879f4a313ccefafba29680fc791e2fb6283d6bcb), [`3a73148`](https://github.com/samirdamle/dci/commit/3a731482311478ba8ca27fa65891e1ffa5328d71), [`558231f`](https://github.com/samirdamle/dci/commit/558231fae4886334ee3fbcb5a9eb85afa9fdf6bc), [`111922f`](https://github.com/samirdamle/dci/commit/111922fdafa60520df12a3b18aa3bb0497693879), [`67b4acc`](https://github.com/samirdamle/dci/commit/67b4accc58b1b30c9884dc1cf4f2069fa93dfd89)]:
  - @samirdamle/dci-core@1.1.0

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
  - @samirdamle/dci-core@1.0.0
