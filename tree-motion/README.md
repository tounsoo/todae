# Filmstrips for pull request #543 (not for merging)

Stills of Tree, Disclosure and Conversation motion, from the built docs site, with timing slowed to 2400ms, linear, for the stills only.

- `after-*`: branch `t3/add-motion-chat-collapsible-tree` at 3b2d40f9786158fbe948d6f8acfb9492f4d7ea34.
- `before-*`: `main` at cd0cd0851dda00b1a500a3976c6d3da520a92be8.
- Engines: Playwright 1.64.1's Chromium, WebKit and Firefox on Linux.
- Frames: before the click, then about 10%, 30%, 50%, 70% and 100% of 2400ms after it by the wall clock, then settled. A frame lands up to about 150ms late, the time the screenshot takes.
- `capture.cjs` takes the frames and `strip.py` lays them out.

Delete this branch once the pull request closes.
