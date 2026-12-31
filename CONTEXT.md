# DCI (Direct Contextual Intelligence)

DCI lets users point at elements on a web page and pass exact structured context to an AI agent instead of describing elements in prose.

## Language

### Core

**DCI Node**:
A DOM element marked with `data-dci` (or captured via fallback) that carries structured context for an AI agent.
_Avoid_: Widget, component, target element

**Selection**:
The current ordered set of DCI Nodes chosen by the user for the next prompt.
_Avoid_: Context list, picked items

**Marker**:
A short visual badge (such as `A`, `B`, or `1`, `2`) assigned to a selected DCI Node so users can refer to it in prompts.
_Avoid_: Variable name, tag, alias

**Private Node**:
A DCI Node with `private: true` whose payload and descendants cannot be selected, read, or sent to the backend.
_Avoid_: Hidden node, redacted item

**Client Action**:
A structured instruction returned by the agent stream asking the page to mutate state or UI.
_Avoid_: Callback, RPC, command

### Multimodal Narration

**Narration**:
A single turn where a user speaks while pointing at, selecting, or drawing over the page.
_Avoid_: Voice memo, dictation, screen recording

**Utterance**:
A continuous segment of recognized speech bounded by voice activity detection or manual start/stop.
_Avoid_: Audio clip, voice message

**Word Timestamp**:
The start and end offset (in milliseconds from narration start) assigned to each transcribed word.
_Avoid_: Timecode, marker

**Ink Mark**:
A freehand vector stroke drawn on the narration overlay during a session (such as a circle, lasso, arrow, line, or underline).
_Avoid_: Drawing, doodle, annotation

**Pointer Dwell**:
A hover event where the user holds the pointer over the same DCI Node long enough to signal focus.
_Avoid_: Mouseover, hover hit

**Timeline**:
The synchronized sequence of transcribed words, pointer dwells, selections, and ink marks sent with a request.
_Avoid_: Transcript log, event dump

**Keyframe Snapshot**:
An optional redacted viewport image with composited ink marks attached when visual context clarifies freehand strokes.
_Avoid_: Screen recording, video frame

**STT Adapter**:
The pluggable interface that converts microphone audio into word-timestamped text (with TinyASR WASM as the default local provider).
_Avoid_: Voice engine, transcriber

**Point Mode**:
The default narration input state where pointer clicks interact with the page and `Alt+Click` selects DCI Nodes while hovers record Pointer Dwells.
_Avoid_: Normal mode, cursor mode

**Draw Mode**:
The narration input state where pointer drags draw Ink Marks on the overlay canvas instead of clicking through to the page.
_Avoid_: Paint mode, pen tool

**Node Reference**:
A short per-request key (reusing a Marker such as `A`, or an index key such as `n1`) that links Timeline events to an entry in `context` without duplicating its payload.
_Avoid_: Pointer ID, element copy

