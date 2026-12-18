---
'@samirdamle/dci-core': patch
---

Lazy-register the text pill's window `pointerup`/`pointercancel` press-end listeners on press start and remove them when the press ends, restoring the documented idle listener set (the idle registrations broke the nightly runtime perf budget). Press-end behaviour is unchanged for pointer, mouse, and pill-touch presses.
