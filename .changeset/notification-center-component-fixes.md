---
"@tounsoo/todae": patch
---

- `usePopover`: fall back to `triggerRef` when restoring focus on close after opening while focus is on `document.body`, and guard closed `Popover.Root` elements against consumer `display` overrides.
- `Drilldown.Root`: snap controlled stack resets without sliding when the enclosing overlay is closed, clear view memory on surface close, and support persistent `Drilldown.Trigger` buttons outside `Drilldown.Viewport`.
- `Menu.Root`: add an optional `restoreFocusRef` prop and restore focus when an open menu unmounts after removing its row.
- `useHotkey`: skip page-level shortcuts while a modal dialog is open unless `allowInModal` is `true`.
