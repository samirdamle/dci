---
status: accepted
---

# Send a hybrid timeline and optional keyframe snapshot inside protocol v1

We represent a narration as a structured JSON timeline (word-timestamped transcript aligned with DCI nodes and gestures) plus optional redacted keyframe snapshot(s) when ink marks exist. Both fields are optional and additive on `DciRequest` inside `PROTOCOL_VERSION = 1`.

## Considered Options

- **Timeline JSON only**: Compact and works with text-only LLMs, but loses spatial meaning when users draw arrows over unannotated charts or canvases.
- **Annotated screenshots only**: Simple for vision models, but drops exact DCI IDs, hierarchy, and word-to-element timing.
- **Bump to `PROTOCOL_VERSION = 2`**: Cleaner break, but forces unnecessary upgrades on existing `@samirdamle/dci-server` users.
- **Hybrid additive fields in protocol v1 (chosen)**: Works with text-only and vision models alike while keeping backward compatibility with v1 endpoints.

## Consequences

- Existing v1 servers ignore unknown optional fields unless they opt in to narration formatting.
- Keyframe snapshots are optional and never sent without explicit privacy redaction for `private` nodes and password inputs.
- Turn-based requests reuse DCI's existing SSE streaming and client-action pipeline.
