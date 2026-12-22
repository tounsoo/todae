import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXTRA_VALUE_EXPORTS, checkUsage } from './checkUsage';
import { listComponentMeta } from './meta';

describe('checkUsage', () => {
  it('requires code, css, or both', () => {
    expect(() => checkUsage({})).toThrow(/code.*css/i);
    expect(() => checkUsage({ code: '   ', css: '' })).toThrow(/code.*css/i);
  });

  it('passes valid Todae TSX and CSS with zero issues', () => {
    const result = checkUsage({
      code: `
        import { Button, Dialog, Field, StringsProvider, ThemeProvider, Tooltip, useTooltip, DEFAULT_STRINGS } from '@tounsoo/todae';
        import { ko } from '@tounsoo/todae/strings/ko';
        import { Stack } from '@tounsoo/todae/stack';
        import type { ButtonVariant } from '@tounsoo/todae';

        export function Example() {
          const tip = useTooltip();
          return (
            <StringsProvider strings={ko}>
            <ThemeProvider appearance="dark">
              <Stack.Root>
              <Button.Root variant="primary" disabled={false} {...tip.getTriggerProps()}>
                Save
              </Button.Root>
              <Button.Root aria-label="Close">
                <Button.Icon><svg /></Button.Icon>
              </Button.Root>
              <Tooltip.Root {...tip.getTooltipProps()}>Save changes</Tooltip.Root>
              <Field.Root invalid={false}>
                <Field.NumberInput defaultValue="42" />
              </Field.Root>
              <Dialog.Root open={false} onOpenChange={() => {}}>
                <Dialog.Title>{DEFAULT_STRINGS.close}</Dialog.Title>
              </Dialog.Root>
              </Stack.Root>
            </ThemeProvider>
            </StringsProvider>
          );
        }
      `,
      css: `
        @layer theme, base, todae, components, utilities;
        @import 'tailwindcss';
        @import '@tounsoo/todae/todae.css';
        @import '@tounsoo/todae/tailwind.css';

        .panel {
          background: var(--todae-color-bg-surface);
          color: var(--todae-color-fg-default);
        }
      `,
    });

    expect(result.ok).toBe(true);
    expect(result.errors).toBe(0);
    expect(result.warnings).toBe(0);
    expect(result.issues).toEqual([]);
    expect(result.nav.what).toBe('usage-check');
  });

  it('flags unknown @tounsoo/todae imports and points recipes to get_recipe', () => {
    const result = checkUsage({
      code: `
        import { DataTable, Combobox, NotARealExport, type ButtonVariant } from '@tounsoo/todae';
      `,
    });

    expect(result.ok).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          severity: 'error',
          rule: 'unknown-import',
          source: 'code',
          message: expect.stringContaining('DataTable'),
          fix: expect.stringContaining('get_recipe'),
          docs: 'recipes/data-table',
        }),
        expect.objectContaining({
          severity: 'error',
          rule: 'unknown-import',
          source: 'code',
          message: expect.stringContaining('Combobox'),
          fix: expect.stringContaining('get_recipe'),
          docs: 'recipes/combobox',
        }),
        expect.objectContaining({
          severity: 'error',
          rule: 'unknown-import',
          source: 'code',
          message: expect.stringContaining('NotARealExport'),
        }),
      ]),
    );
    expect(result.issues.some((issue) => issue.message.includes('ButtonVariant'))).toBe(false);
  });

  it('flags bare namespace tags, aliased namespaces, and invented Tooltip/Popover/Field parts', () => {
    const result = checkUsage({
      code: `
        import { Button as Btn, Tooltip, Popover, Field } from '@tounsoo/todae';

        export function Broken() {
          return (
            <>
              <Btn>Click</Btn>
              <Tooltip.Trigger>Hover</Tooltip.Trigger>
              <Tooltip.Content>Tip</Tooltip.Content>
              <Popover.Trigger>Open</Popover.Trigger>
              <Popover.Content>Body</Popover.Content>
              <Field.Input />
            </>
          );
        }
      `,
    });

    expect(result.ok).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ rule: 'bare-namespace', message: expect.stringContaining('Button'), fix: expect.stringContaining('Button.Root') }),
        expect.objectContaining({ rule: 'unknown-part', message: expect.stringContaining('Tooltip.Trigger'), fix: expect.stringContaining('useTooltip') }),
        expect.objectContaining({ rule: 'unknown-part', message: expect.stringContaining('Tooltip.Content'), fix: expect.stringContaining('Tooltip.Root') }),
        expect.objectContaining({ rule: 'unknown-part', message: expect.stringContaining('Popover.Trigger'), fix: expect.stringContaining('usePopover') }),
        expect.objectContaining({ rule: 'unknown-part', message: expect.stringContaining('Popover.Content'), fix: expect.stringContaining('Popover.Root') }),
        expect.objectContaining({ rule: 'unknown-part', message: expect.stringContaining('Field.Input'), fix: expect.stringContaining('Field.TextInput') }),
      ]),
    );
  });

  it('flags prop-naming mistakes, Field.TextInput type="number" or "hidden", invalid Button render targets, and unlabeled icon buttons', () => {
    const result = checkUsage({
      code: `
        import { Button, Field, Steps } from '@tounsoo/todae';

        export function FormSnippet() {
          return (
            <>
              <Field.Root isDisabled error="bad">
                <Field.TextInput type="number" />
                <Field.TextInput type="hidden" />
              </Field.Root>
              <Button.Root isDisabled render={<div />}>Go</Button.Root>
              <Button.Root>
                <Button.Icon><svg /></Button.Icon>
              </Button.Root>
              <Steps.Root>
                <Steps.Item error>Allowed error prop on Steps.Item</Steps.Item>
              </Steps.Root>
            </>
          );
        }
      `,
    });

    expect(result.ok).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ severity: 'error', rule: 'prop-naming', message: expect.stringContaining('isDisabled'), fix: expect.stringContaining('disabled') }),
        expect.objectContaining({ severity: 'error', rule: 'prop-naming', message: expect.stringContaining('error'), fix: expect.stringContaining('invalid') }),
        expect.objectContaining({ severity: 'error', rule: 'field-number-type', fix: expect.stringContaining('Field.NumberInput') }),
        expect.objectContaining({ severity: 'error', rule: 'field-hidden-type' }),
        expect.objectContaining({ severity: 'error', rule: 'invalid-button-render', fix: expect.stringContaining('<a>') }),
        expect.objectContaining({ severity: 'warning', rule: 'icon-button-label', fix: expect.stringContaining('aria-label') }),
      ]),
    );
    expect(result.issues.filter((issue) => issue.rule === 'prop-naming' && issue.message.includes('Steps.Item'))).toEqual([]);
  });

  it('ignores issues inside comments and string literals', () => {
    const result = checkUsage({
      code: `
        // <Button>not real</Button> <Tooltip.Trigger />
        /* <Field.TextInput type="number" /> */
        const note = "<Button>text</Button>";
      `,
      css: `
        /* @theme { --color-x: var(--todae-does-not-exist); } */
      `,
    });

    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it('checks CSS for unknown --todae-* variables, @theme without inline, and missing Tailwind cascade layer order', () => {
    const result = checkUsage({
      css: `
        @import 'tailwindcss';
        @import '@tounsoo/todae/todae.css';

        @theme {
          --color-accent: var(--todae-color-accent);
        }

        .box {
          color: var(--todae-color-fg-defualt);
        }
      `,
    });

    expect(result.ok).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          severity: 'warning',
          rule: 'tailwind-layer-order',
          source: 'css',
          fix: expect.stringContaining('@layer theme, base, todae, components, utilities;'),
        }),
        expect.objectContaining({
          severity: 'error',
          rule: 'tailwind-theme-inline',
          source: 'css',
          fix: expect.stringContaining('@theme inline'),
        }),
        expect.objectContaining({
          severity: 'warning',
          rule: 'unknown-token-var',
          source: 'css',
          message: expect.stringContaining('--todae-color-accent'),
          fix: expect.stringContaining('--todae-color-accent-default'),
        }),
        expect.objectContaining({
          severity: 'warning',
          rule: 'unknown-token-var',
          source: 'css',
          message: expect.stringContaining('--todae-color-fg-defualt'),
          fix: expect.stringContaining('--todae-color-fg-default'),
        }),
      ]),
    );
  });

  it('recognizes every runtime value export from packages/design-system/src/index.ts', () => {
    const schemaTop = new Set(listComponentMeta().map((row) => row.name.split('.')[0]!));
    const known = new Set([...schemaTop, ...EXTRA_VALUE_EXPORTS]);
    const indexSource = readFileSync(new URL('../../../../packages/design-system/src/index.ts', import.meta.url), 'utf8');
    const missing: string[] = [];
    for (const block of indexSource.matchAll(/export\s*\{([^}]+)\}/g)) {
      for (const spec of block[1]!.split(',')) {
        const trimmed = spec.trim();
        if (!trimmed || trimmed.startsWith('type ')) continue;
        const asMatch = trimmed.match(/\bas\s+([A-Za-z_$][\w$]*)$/);
        const name = asMatch ? asMatch[1]! : trimmed.split(/\s+/)[0]!;
        if (name && !known.has(name)) missing.push(name);
      }
    }
    expect(missing).toEqual([]);
  });
});
