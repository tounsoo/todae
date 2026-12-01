---
'@tounsoo/todae': minor
---

Add motion presets, `MotionProvider` and `useMotion` on `data-motion` (`standard`, `snappy`, `expressive` and `calm`), and the `linearEasing` token type for springs, written as CSS `linear()` with a `cubicBezier` fallback and the plain enter curve under reduced motion. A spring set through ThemeProvider `overrides` follows reduced motion in CSS too.

- A company token package that sets a motion role (`motion.<role>.duration.*`), a component's `motion.easing.enter` or `exit`, `popover.motion.scale` or `dialog.motion.offset` in its `contract` set moves it to a context of a `motion` modifier, such as `standard`, whose `dev.todae` extension is `{ "layer": "motion", "attribute": "data-motion", "inputs": true }`, as `examples/fernway` does.
- A ThemeProvider override of one of those tokens no longer reaches inside a nested `MotionProvider`; set it inside the provider, or set the preset's token in your token package.
