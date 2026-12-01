---
'@tounsoo/todae': patch
---

Tree's child groups grow and shrink as a branch opens and closes, with a fade, on `tree.motion.*`, in every engine, by CSS alone. Under reduced motion they only fade. A closed group now keeps its box, at no height, and hides its rows with `visibility: hidden` (and, once it has closed, `content-visibility: hidden`) rather than `display: none`, and takes `aria-hidden` and `inert` with `hidden`, so it leaves the accessibility tree and takes no presses while it is still drawn.
