---
'@tounsoo/todae': minor
---

Tree's child groups grow and shrink as a branch opens and closes, with a fade, on `tree.motion.*`, in every engine, by CSS alone, and only fade under reduced motion.

- `Tree.Group` no longer takes `aria-hidden` or `inert`: a closed group sets both itself, with `hidden`, so remove them from your `Tree.Group`.
- A branch `Tree.Item` is now a grid and its closed `Tree.Group` keeps a box at no height instead of `display: none`, so drop a stylesheet rule that sets `display` on either, or that counts on a closed group having no box, and expect anything an item holds besides its `Tree.Label` and `Tree.Group` to sit after the group.
