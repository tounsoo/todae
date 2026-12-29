---
"@tounsoo/todae": patch
---

- `Field.NumberInput`: commit the typed draft before calling the consumer `onBlur` handler.
- `Contents.Root`: add `scroll="container"` so `Contents.Link` clicks scroll an overflowing ancestor container directly to the heading's scroll-padding and scroll-margin line without jumping the outer page.
