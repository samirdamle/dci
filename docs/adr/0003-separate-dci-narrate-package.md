---
status: accepted
---

# Ship narration in a separate `@samirdamle/dci-narrate` package

We put narration (audio capture, TinyASR worker, ink overlay, stroke classifier, and temporal aligner) in a new optional package `@samirdamle/dci-narrate` with React bindings at `@samirdamle/dci-narrate/react`. Existing `@samirdamle/dci-core` and `@samirdamle/dci-react` packages remain unchanged in bundle size.

## Considered Options

- **Add narration inside `@samirdamle/dci-core` and `@samirdamle/dci-react`**: Simpler import path, but pushes core past its 40 KB gzip limit and forces every DCI app to ship unused voice/ink code.
- **Prototype inside `apps/demo` only**: Fast first demo, but makes reuse across apps harder and drifts from DCI's headless-first SDK design.
- **Separate `@samirdamle/dci-narrate` package with `/react` subpath (chosen)**: Preserves `.size-limit.json` budgets, keeps TinyASR WASM isolated, and allows zero-cost opt-in.

## Consequences

- `@samirdamle/dci-core` stays ≤ 40 KB gzipped and `@samirdamle/dci-react` stays ≤ 2 KB gzipped.
- Apps opt in by adding `@samirdamle/dci-narrate` and wiring it to an existing `DciInstance` (or `useDci()`).
- `@samirdamle/dci-server` exports `formatNarrationForPrompt()` so servers can format narration payloads without depending on browser packages.
