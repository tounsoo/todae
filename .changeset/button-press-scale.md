---
'@tounsoo/todae': patch
---

Add `button.base.motion.press.scale`, an opt-in press scale for `Button.Root` that is 1 by default, so nothing moves until a theme sets it; a pressed button then shrinks by a transform and grows back on `control.motion`, keeps its hit area and moves nothing around it, and never scales under reduced motion.
