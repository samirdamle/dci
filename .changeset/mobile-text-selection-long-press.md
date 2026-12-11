---
'@samirdamle/dci-core': patch
---

Disable `longPress` by default (`bindings.longPress: false`) so mobile long-press stays free for native text selection when Select mode is off (opt in with `bindings: { longPress: true }`), and reset `text-pill` press tracking on `pointerup` and `pointercancel` so the **Ask about this** pill appears after touch selection.
