# Filmstrips for pull request #543 (not for merging)

Stills of Tree, Disclosure and Conversation motion, taken from the built docs site. Timing is slowed to 2400ms, linear, for the stills only.

- `after-*`: branch `t3/add-motion-chat-collapsible-tree` at 4beda79988ffeda2b83af674d88de7bb0fbead03.
- `before-*`: `main` at cd0cd0851dda00b1a500a3976c6d3da520a92be8.
- Engines: Playwright 1.64.1's Chromium, WebKit and Firefox, on Linux.
- Frames: one before the click; then about 10%, 30%, 50%, 70% and 100% of 2400ms after it, by the wall clock; then one once settled. A frame can land up to about 150ms late, which is how long the screenshot takes.
- `capture.cjs` takes the frames, and `strip.py` lays them out.

Delete this branch once the pull request closes.
