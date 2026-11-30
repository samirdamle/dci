---
'@samirdamle/dci-core': patch
---

Double-tap to select every node of the same type now works in WebKit (Safari). WebKit swallows the clicks of a rapid double-tap (it claims the pair for double-tap zoom), so the click-based detector never saw it and the double tap did nothing; DCI now detects it on the second tap's pointerup.
