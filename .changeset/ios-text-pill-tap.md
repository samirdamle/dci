---
'@samirdamle/dci-core': patch
---

Preserve the shown text selection snapshot across pill presses so tapping **Ask about this** on iOS Safari still adds the text item and opens the chat even when the browser collapses `window.getSelection()` before `click`.
