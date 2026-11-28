# Fernway: a second brand on Todae

Fernway is a made-up cabin-booking company. This app themes Todae for it with tokens only: no CSS written against a Todae component, and no fork. It uses `@tounsoo/todae` through its published entry points, the way an app outside this repository would.

## What it changes

- `tokens/core.json` extends Todae's `core` set: warm stone grays in place of Todae's cool ones, rounder radii, a humanist font stack, a heavier bold, and slower steps at the long end of the motion scale.
- `tokens/appearance/*.json` adds to Todae's `appearance` modifier: a forest green accent for light and dark, and Fernway's own `fernway.hero.*` colors.
- `tokens/button.json` extends Todae's `button` set to make every button a pill, `tokens/contract.json` extends the `contract` set to give cards a shadow, to set `Text.Root variant="label"` in mono capitals with wider letter spacing, and to lift toasts a little further, and `tokens/motion/standard.json` extends the `standard` context of Todae's `motion` modifier to give Fernway its motion: each motion role a little slower, gentler curves on popovers, dialogs, toasts, sheets and drawers, popovers that grow a little more, and dialogs whose rise lands softly. Under reduced motion Todae drops the rise and the grow, and the fades keep Fernway's timing.
- `src/app.css` sets the wordmark and cabin names with `font-size: var(--todae-font-size-4)`. Text has no `size` prop, and changing `font.size.4` resizes every use of that step.
- `tokens/button.soft.json` adds a `soft` button variant, declared to TypeScript in `src/todae.d.ts`.
- `tokens/fernway.json` is a set of Fernway's own tokens, which `src/app.css` reads.
- `vite.config.ts` uses `@vitejs/plugin-react`, which also hides the warning a plain Vite build prints about the `"use client"` line at the top of Todae's bundle. The line is there for React Server Components and is safe to ignore.
- `src/App.tsx` sets a partner lodge's colors at runtime with `ThemeProvider` `overrides` and the generated `THEME_OVERRIDE_TYPES`.
- `tokens/business.resolver.json` is Fernway for business: the same token files plus `tokens/business/*.json`, which change the accent and hero colors. `pnpm --filter fernway-example tokens` builds it with `--scope .business`, so its CSS applies only inside the "For business" panel, which follows the page's light or dark appearance.

To change one of Todae's tokens, put it in a set or modifier with the same name as the Todae one that declares it. Each row of the token catalog, `@tounsoo/todae/tokens.json`, names that entry in `entry`. [Build on Todae](https://todae.omsoo.design/guides/build-on-todae) explains each entry. The build names the right one when a token is in the wrong place.

## Run it

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm build:ds
pnpm install --frozen-lockfile --offline
pnpm --filter fernway-example dev
```

The second install links the `todae-tokens` command, which only exists once the package is built. An app that installs `@tounsoo/todae` from npm gets it on the first install.

`pnpm --filter fernway-example tokens` runs `todae-tokens build`, which writes `src/theme/todae-theme.css`, `src/theme/tokens.catalog.json` and `src/theme/todae-theme.types.ts`, then builds Fernway for business into `src/theme/business.*`. They are generated on every `dev` and `build`, so they are not committed.
