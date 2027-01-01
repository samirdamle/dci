# @samirdamle/dci-narrate

## 0.2.0

### Minor Changes

- [#156](https://github.com/samirdamle/dci/pull/156) [`56a3a36`](https://github.com/samirdamle/dci/commit/56a3a3621c65c4fbb06c9fb3da29c9ef8c25510c) Thanks [@samirdamle](https://github.com/samirdamle)! - Add `@samirdamle/dci-narrate` with pure narration engine modules (simplification, stroke classification, geometric hit-testing, node references, pointer dwell tracking, and temporal alignment).

- [#157](https://github.com/samirdamle/dci/pull/157) [`94e769a`](https://github.com/samirdamle/dci/commit/94e769a95dd2d957f51027dbcabd08666e227627) Thanks [@samirdamle](https://github.com/samirdamle)! - Add pluggable `SttAdapter` interface, deterministic fake adapter, single-threaded TinyASR WASM worker adapter (with OPFS/IndexedDB caching, Relaxed SIMD probe, gzip magic-byte guard, and context biasing), `AudioWorklet` mic capture with PCM disposal and duration guard, and optional Web Speech API fallback.

- [#158](https://github.com/samirdamle/dci/pull/158) [`4dd8df6`](https://github.com/samirdamle/dci/commit/4dd8df618f1cf20a0a98f5a9856deb2cd810269e) Thanks [@samirdamle](https://github.com/samirdamle)! - Add redacted keyframe snapshot pipeline (pluggable `captureDom` with wireframe SVG fallback), framework-agnostic `createNarrationController()` state machine, Shadow DOM ink overlay and accessible floating bar (`mountNarrationOverlay()`), and `@samirdamle/dci-narrate/react` bindings (`useNarration`, `DciNarrationBar`).

### Patch Changes

- Updated dependencies [[`c95ad58`](https://github.com/samirdamle/dci/commit/c95ad58280958084f726e83dd9c005c90de97821), [`e908690`](https://github.com/samirdamle/dci/commit/e908690c3f7726a1f18839fe4b4c275bbcf6d02b)]:
  - @samirdamle/dci-core@1.2.0
  - @samirdamle/dci-protocol@1.2.0
