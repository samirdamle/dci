---
status: accepted
---

# Run TinyASR as single-threaded WASM inside a Web Worker

We run TinyASR in the browser using single-threaded WebAssembly (with Relaxed SIMD fallback) inside a dedicated Web Worker instead of multi-threaded WASM with `SharedArrayBuffer`. Most host web applications cannot enable `COOP`/`COEP` response headers without breaking third-party iframes, CDNs, or auth popups.

## Considered Options

- **Multi-threaded WASM (`SharedArrayBuffer` + `COOP`/`COEP`)**: Faster raw throughput, but incompatible with typical drop-in SDK embedding and many host apps.
- **Server-side or cloud STT only**: Removes browser memory load, but sends raw audio off-device and adds hosting cost and latency.
- **Single-threaded WASM in a Web Worker (chosen)**: Runs offline, keeps audio local, avoids `COOP`/`COEP`, and keeps the UI thread responsive.

## Consequences

- Single-threaded inference uses ~100–120 MiB RAM inside the worker and runs slightly slower on low-end CPUs than multi-threaded WASM.
- We detect Relaxed SIMD support with `WebAssembly.validate()` and fall back to baseline SIMD128 WASM.
- We keep TinyASR behind a pluggable STT Adapter so apps can swap in Web Speech API or cloud providers when needed.
