---
name: todae
description: Build React UI and company design systems on @tounsoo/todae without forking. Use when installing @tounsoo/todae, composing components, hooks or recipes, styling with Tailwind CSS v4, or layering tokens with todae-tokens.
---

# Using `@tounsoo/todae`

Todae is a low-level React 19 design system built on native browser primitives (Popover API, `<dialog>`, CSS anchor positioning, cascade layers) and DTCG tokens. Layer company tokens, TS augmentations, and thin wrappers without forking.

## Lookup and verify loop

1. Connect the Todae MCP server (`https://todae.omsoo.design/api/mcp`) when available.
2. Read in steps: `search_docs` → `get_docs_page` → `get_example` (or `get_recipe`, `get_guide`).
3. On `0.x`, installed `@tounsoo/todae/schema/components.json` and `@tounsoo/todae/tokens.json` win over remote docs; call `get_changes` when upgrading.
4. Call `check_usage` on generated TSX and CSS before finishing.

## Setup and CSS layers

- Needs React 19 and TypeScript `>=6.0` (`typescript@~6.0` with Next.js/typescript-eslint).
- Load `@tounsoo/todae/todae.css` once (`@layer todae`, so unlayered resets override it).
- With Tailwind CSS v4, declare `@layer` **before** `@import`, and use `@tounsoo/todae/tailwind.css` or `@theme inline` (plain `@theme` around `var(--todae-*)` breaks runtime appearance/density switching):

```css
@layer theme, base, todae, components, utilities;
@import 'tailwindcss';
@import '@tounsoo/todae/todae.css';
@import '@tounsoo/todae/tailwind.css';
```

- **RSC & tree-shaking:** Root `@tounsoo/todae` is `'use client'`; import server-safe parts from subpaths (`@tounsoo/todae/stack`, `@tounsoo/todae/text`, `@tounsoo/todae/badge`, `@tounsoo/todae/card`), and import `Field` via `import * as Field from '@tounsoo/todae/field'` to drop unused input controls.
- **Locale packs:** Import Korean strings from `@tounsoo/todae/strings/ko` (`import { ko } from '@tounsoo/todae/strings/ko'`) for `StringsProvider`.

## Composition and API rules

- **Compound namespaces:** Render `<Button.Root>`, `<Dialog.Title>`, `<Field.TextInput>` — never bare `<Button>` or nested `<Field.Button.Root>`. Providers (`ThemeProvider`, `DensityProvider`, `MotionProvider`, `StringsProvider`, `GlyphsProvider`) are plain components.
- **Hook-driven overlays:** `Tooltip` and `Popover` have no `.Trigger`/`.Content`. Spread `useTooltip()` / `usePopover()` `getTriggerProps()` and `getTooltipProps()` / `getPopoverProps()`. `Menu` is the exception (`Menu.Trigger`, `Menu.Content`).
- **Field chrome vs. siblings:** `Field.Root` hosts the control, `Field.Icon`/`Field.Affix`, `Field.Picker`, or an inline icon-only `Button.Root`. Keep `Label.Root` (`htmlFor`), `Description.Root` (`id`), `ErrorMessage.Root`, and standalone `Popover.Root` as siblings in `Field.Group`; do not set `role="button"` on `Field.Root`.
- **Adornments & typed inputs:** `Field.Icon`/`Field.Affix` follow DOM order (no `side` prop). Use `Field.NumberInput`, `Field.DateInput`, `Field.DateRangeInput`, `Field.TimeInput`, and `Field.DateTimeInput` instead of `<Field.TextInput type="number"|"date"|"time"|"hidden">`. Custom controls join validation via `useField().getValueInputProps(options, control)`.
- **Form state props:** Use `disabled` and `invalid` — not `isDisabled`, `isInvalid`, or `error` (`Steps.Item` and `Attachment.Root` use `status="error"`).
- **Polymorphic `render` prop:** Pass a function `render={(props) => <a {...props} href="…" />}` (not a JSX element). `Button.Root`/`Toast.Action`/`Drilldown.Trigger` return `<a>`, `<button>`, or a router link rendering `<a>`; `Link.Root`/`Nav.Link`/`Contents.Link` return `<a>`.
- **Icon-only buttons & streaming:** Icon-only `<Button.Root>` needs `aria-label` (its built-in tooltip; pass `tooltip={false}` with `useTooltip`). Tooltips do not open on tap — use `Popover` for touch info. For streaming AI status without token spam, use `useStreamingStatus` (with `announceMessages={false}` on `Conversation.Root`).
- **Recipes:** `DataTable`, `Combobox`, `CommandPalette`, `Wizard`, `SignIn`, `virtualization`, `diff-review`, and `ai-workspace` are recipes (`get_recipe`), not package exports. Copy them, keep Todae hooks (`useCombobox`, `useRovingFocus`) for keyboard/ARIA behavior, and swap in company wrappers/tokens.

```tsx
import { useId } from 'react';
import { Button, Field, Label, Popover, usePopover } from '@tounsoo/todae';

export function FilterField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const inputId = useId();
  const pop = usePopover();
  return (
    <>
      <Field.Group>
        <Label.Root htmlFor={inputId}>Filter</Label.Root>
        <Field.Root>
          <Field.TextInput id={inputId} value={value} onChange={(e) => onChange(e.target.value)} />
        </Field.Root>
      </Field.Group>
      <Button.Root {...pop.getTriggerProps()}>Options</Button.Root>
      <Popover.Root {...pop.getPopoverProps()}>Panel content</Popover.Root>
    </>
  );
}
```

## Layering a company design system

1. Read `get_guide` (`build-on-todae`), draft files with `scaffold_design_system`, and verify with `build_tokens` or `todae-tokens build` (`--tailwind` for `@theme inline`, `--figma` for Figma Variables JSON, `--scope` for scoped themes).
2. Load company CSS after `@tounsoo/todae/todae.css`. For runtime overrides, pass `overrides` and generated `THEME_OVERRIDE_TYPES` (`overrideTypes`) to `ThemeProvider`.
3. Augment `declare module '@tounsoo/todae'` for custom `ButtonVariants`, `Densities`, `Motions`, or `TextVariants`. Keep wrappers thin: forward rest props and `ref`, and merge `className`.
4. Govern tokens in CI with `todae-tokens api-check` and `todae-tokens consumers`, and lint consumer code with `@tounsoo/todae/eslint` and `@tounsoo/todae/stylelint`.
