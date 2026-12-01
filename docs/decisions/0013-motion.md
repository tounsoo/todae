# 0013. Motion comes from role and component tokens

- **Date:** 2026-11-07
- **Status:** Active
- **Source:** [ARCHITECTURE.md, Motion](../../ARCHITECTURE.md#platform), and the pull requests named below.

## Decision

Every animation reads its timing and curve from tokens. The rules, and the reason for each choice, are in the Motion entry of [ARCHITECTURE.md](../../ARCHITECTURE.md#platform); this record only lists the dated decisions and where they landed.

- **2026-11-03:** the core enter and exit curves; a scale and rise for Dialog, Popover and Menu; the `selection` and `tabs` motion tokens.
- **2026-11-04:** slower Popover, Menu and Dialog timings; the five motion roles (`motion.reveal`, `popup`, `window`, `panel`, `notice`); Popover moving by attributes.
- **2026-11-05:** the Mention popups fade out; Coachmark's `move` pair.
- **2026-11-07:** the motion review's changes, in pull requests 401 (reduced motion), 404 (height changes), 399 (Tooltip), 402 (hover fades), 400 (Progress, Meter, Alert and ErrorMessage) and 403 (Conversation); the overlay curves folded into the core curves, `toast.motion.offset` and Coachmark's own popup timing (410); the caret's `field.code.caret.motion.duration`, `conversation.motion.duration.glide`, and Skeleton keeping its own pulse curve.
- **2026-11-27:** opt-in motion that starts at 0 (`popover.motion.offset`, `tooltip.motion.offset`, `tabs.motion.panel.duration`), Skeleton's `shimmer` variant with `skeleton.shimmer.color`, `steps.motion` and the Menu and OptionList check motion (`menu.item.check.motion`, `option.check.motion`), every one starting at 0 so Graphite moves as before.
- **2026-11-28:** opt-in hover fades on Calendar, Contents, Field, Form's summary buttons, Mention, Nav, Splitter, Tabs and Tree with `control.motion.extended.duration`, 0ms by default, on `control.motion.easing`.
- **2026-11-28:** Button's press scale, `button.base.motion.press.scale` (1, so off), timed by `control.motion` (Ben approved it at 11:31am PT).
- **2026-11-28:** motion presets, the `motion` modifier on `data-motion` with `MotionProvider` and `useMotion` (`standard`, `snappy`, `expressive` and `calm`), between density and the contract; the roles, the enter and exit curves of what appears and goes, `popover.motion.scale` and `dialog.motion.offset` moved into the preset files under `tokens/motion/`; the `linearEasing` type for springs, with a required `cubicBezier` fallback and the plain enter curve under reduced motion.
- **2026-11-30:** motion is CSS alone, Chrome first, with Safari and Firefox matched where CSS allows and no script that measures or drives motion (Ben, 7:18pm PT), which the presets keep to, since `MotionProvider` only sets `data-motion` and a spring is CSS `linear()`; Tree's groups open and close by a grid row on `tree.motion.*` in every engine, replacing the 2026-11-07 choice to keep them instant.

## Why

The 1.0 gap review asked for one enter and exit shape and a real exit curve, and tokens let a theme retime every component of one role, or one component, in one place.
