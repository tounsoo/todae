---
'@tounsoo/todae': minor
---

The token build and ThemeProvider's override check now hold the selected tab's `tabs.indicator.color` on `tabs.border` and the Contents marker `contents.marker.color` on `contents.rule.color` to APCA Lc 30, as they already did for progress fills on `progress.track`.

- If your theme's tab indicator or contents marker is about as light as the line it lies on, `todae-tokens build` now fails and names the nearest lightness that passes. Set that lightness, give `tabs.border` and `contents.rule.color` a color of their own, or retune the pair in your resolver's contrast list.
