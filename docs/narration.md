# Multimodal Narration

`@samirdamle/dci-narrate` lets users speak while pointing at, selecting, and drawing over DCI nodes. It keeps `@samirdamle/dci-core` and `@samirdamle/dci-react` unchanged in size.

See [docs/specs/narration.md](specs/narration.md) and [CONTEXT.md](../CONTEXT.md) for the design specification and glossary.

## Install

```sh
npm install @samirdamle/dci-narrate
```

React bindings are exported at `@samirdamle/dci-narrate/react` (optional peer dependency `react >= 18`).

## Quick start

```ts
import {
  createNarrationController,
  createTinyAsrAdapter,
  mountNarrationOverlay,
} from '@samirdamle/dci-narrate';

const controller = createNarrationController({
  stt: createTinyAsrAdapter(),
  onSend: async ({ prompt, context, narration }) => {
    await fetch('/api/dci', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        v: 1,
        sessionId: 'demo',
        prompt,
        context,
        page: { url: location.href, title: document.title },
        narration,
      }),
    });
  },
});

const overlay = mountNarrationOverlay(controller);
```

## TinyASR model loading

TinyASR runs locally as single-threaded WebAssembly inside a Web Worker. It requires no `COOP`/`COEP` headers.

- Single-threaded binaries: `tinyasr-relaxed.wasm` (881 KB, auto-selected when `WebAssembly.validate()` succeeds) and `tinyasr.wasm` (886 KB fallback).
- Default English-capable model pack: `models/en-es-it-pt.tzf.gz` (~30.7 MiB) plus `models/silero_vad.onnx.gz` (~1.85 MiB).
- Models download lazily on the first narration click and cache in OPFS (with IndexedDB fallback).
- Override `wasmBaseUrl`, `modelBaseUrl`, or `modelFile` to self-host artifacts.
- Pass `createWebSpeechAdapter()` as an optional browser fallback when offline without cached weights.

## Server formatting

Format `req.narration` on your server with `@samirdamle/dci-server`:

```ts
import { dciHandler, formatNarrationForPrompt } from '@samirdamle/dci-server';

export const POST = dciHandler(async (req, stream) => {
  if (req.narration) {
    const block = formatNarrationForPrompt(req.narration, req.context, { style: 'xml' });
    stream.text(block);
  }
});
```

Raw snapshot base64 data is omitted from text prompts. Pass `req.narration.snapshots` separately to vision-capable model APIs.

## Privacy and snapshots

- `private: true` DCI nodes, their descendants, and `input[type="password"]` fields are excluded from pointer dwells, hit-testing, and wireframe snapshots.
- Keyframe snapshots are captured only when ink marks exist (default `snapshotMode: 'auto'`).
- Supply `captureDom` to render redacted DOM pixels (for example using `modern-screenshot` or `html-to-image`). When omitted or when `captureDom` throws, DCI falls back to a schematic wireframe SVG.
- Raw PCM audio buffers are zeroed immediately after transcription or abort and never leave the browser.

## Content Security Policy (CSP)

When enforcing a strict CSP with `createTinyAsrAdapter()`, allow:

- `script-src 'wasm-unsafe-eval'` (required to compile WebAssembly modules)
- `worker-src 'self' blob:` (required for the inline Web Worker)
- `connect-src https://huggingface.co https://us.aws.cdn.hf.co https://raw.githubusercontent.com` (or your self-hosted `modelBaseUrl` and `wasmBaseUrl`)
- `media-src blob:` (optional if using audio preview tools)
