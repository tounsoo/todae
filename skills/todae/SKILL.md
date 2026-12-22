---
name: todae
description: Build React UI and company design systems on @tounsoo/todae without forking. Use when installing @tounsoo/todae, composing Todae components, hooks or recipes, styling alongside Tailwind CSS v4, or building and governing company design tokens with todae-tokens.
---

# Using `@tounsoo/todae`

Todae is a low-level React 19 design system built on native browser primitives (Popover API, `<dialog>`, CSS anchor positioning, cascade layers) and DTCG design tokens. Companies layer tokens, TypeScript module augmentations, and thin wrappers on top without forking.

## Lookup and verify loop

1. Connect the Todae MCP server (`https://todae.omsoo.design/api/mcp`) when available.
2. Read in steps: `search_docs` → `get_docs_page` → `get_example` (or `get_recipe` for copyable patterns).
3. Installed package truth wins on `0.x`: check `@tounsoo/todae/schema/components.json` and `@tounsoo/todae/tokens.json` in `node_modules` for the exact installed API, and call `get_changes` when upgrading.
4. Before finishing, call `check_usage` on generated TSX and CSS snippets to catch invalid imports, compound parts, props, composition, token vars, and CSS layer order.

## Setup and CSS layers

- Requires React 19 and TypeScript `>=6.0` (install `typescript@~6.0` with Next.js/typescript-eslint).
- Load `@tounsoo/todae/todae.css` once. Its rules live in `@layer todae`, so unlayered resets override it.
- With Tailwind CSS v4, declare the layer order **before** any `@import`, and use `@tounsoo/todae/tailwind.css` or `@theme inline` (never plain `@theme` around `var(--todae-*)`, which breaks runtime appearance and density switching):

```css
@layer theme, base, todae, components, utilities;
@import 'tailwindcss';
@import '@tounsoo/todae/todae.css';
@import '@tounsoo/todae/tailwind.css';
```

- **React Server Components:** `@tounsoo/todae` is a `'use client'` module. Import server-safe components from their subpath (for example `@tounsoo/todae/stack`, `@tounsoo/todae/text`, `@tounsoo/todae/badge`, `@tounsoo/todae/card`).
- **Locale packs:** Import tree-shakeable strings from `@tounsoo/todae/strings/ko` (`import { ko } from '@tounsoo/todae/strings/ko'`) and pass them to `StringsProvider`.

## Composition and API rules

- **Compound namespaces, never bare or nested:** Render `<Button.Root>`, `<Dialog.Title>`, `<Field.TextInput>` — never bare `<Button>` and never nested namespaces like `<Field.Button.Root>`. Providers (`ThemeProvider`, `DensityProvider`, `MotionProvider`, `StringsProvider`, `GlyphsProvider`) are plain components.
- **Hook-driven overlays:** `Tooltip` and `Popover` have no `.Trigger` or `.Content`. Keep state in `useTooltip()` or `usePopover()` and spread `getTriggerProps()` and `getTooltipProps()`/`getPopoverProps()`. `Menu` is the exception (`Menu.Trigger`, `Menu.Content`).
- **Field chrome vs. siblings:** `Field.Root` is chrome only. Keep `Label.Root` (requires `htmlFor`), `Description.Root` (requires `id`), `ErrorMessage.Root`, and any `Popover.Root` as siblings of `Field.Root` inside `Field.Group` — never inside `Field.Root`. Never put `role="button"` on `Field.Root`.
- **Field adornments and typed inputs:** `Field.Icon` and `Field.Affix` follow DOM order (no `side` prop). Use `Field.NumberInput`, `Field.DateInput`, `Field.DateRangeInput`, `Field.TimeInput`, and `Field.DateTimeInput` — never `<Field.TextInput type="number">`, `type="date"`, `type="time"`, or `type="hidden"`. Custom non-native controls join native form validation via `useField().getValueInputProps(options, control)`.
- **Form state props:** Use `disabled` and `invalid` — never `isDisabled`, `isInvalid`, or `error` (except `Steps.Item`).
- **Polymorphic `render` prop:** Pass a **function** `render={(props) => <a {...props} href="…" />}` (never a JSX element). `Button.Root`, `Toast.Action`, and `Drilldown.Trigger` must return `<a>`, `<button>`, or a router link rendering `<a>`; `Link.Root`, `Nav.Link`, and `Contents.Link` must return `<a>`.
- **Icon-only buttons and touch:** An icon-only `<Button.Root>` needs `aria-label`, which it displays as its own tooltip (pass `tooltip={false}` when pairing with `useTooltip`). Tooltips do not open on tap — put touch-essential content in a `Popover`.
- **Recipes are copied, not imported:** Patterns like `DataTable`, `Combobox`, `CommandPalette`, `Wizard`, and `SignIn` are recipes (`get_recipe`), not exports of `@tounsoo/todae`.

```tsx
import { Button, Field, Label, Popover, usePopover } from '@tounsoo/todae';

export function FilterField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const pop = usePopover();
  return (
    <>
      <Field.Group>
        <Label.Root htmlFor="filter-q">Filter</Label.Root>
        <Field.Root>
          <Field.TextInput id="filter-q" value={value} onChange={(e) => onChange(e.target.value)} />
        </Field.Root>
      </Field.Group>
      <Button.Root {...pop.getTriggerProps()}>Options</Button.Root>
      <Popover.Root {...pop.getPopoverProps()}>Panel content</Popover.Root>
    </>
  );
}
```

## Layering a company design system

1. Draft a company resolver and token files with `scaffold_design_system` (or follow `examples/fernway`), then verify with `build_tokens` or `todae-tokens build`.
2. Pass `--tailwind` to `todae-tokens build` to generate a company `@theme inline` file for Tailwind CSS v4, or `--scope` to scope a theme to a selector.
3. Load the built company CSS after `@tounsoo/todae/todae.css`, and augment `declare module '@tounsoo/todae'` for custom `ButtonVariants`, `Densities`, `Motions`, or `TextVariants`.
4. Enforce non-breaking token changes in CI with `todae-tokens api-check` and find affected files with `todae-tokens consumers`.
