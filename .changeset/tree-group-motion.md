---
'@tounsoo/todae': patch
---

Tree's child groups grow and shrink as a branch opens and closes, with a fade, on `tree.motion.*`, in every engine, by CSS alone. Under reduced motion they only fade. A closed group now hides its rows with `content-visibility: hidden` rather than `display: none`, and takes `aria-hidden` and `inert` with `hidden`, so it leaves the accessibility tree and takes no presses while it is still drawn.
