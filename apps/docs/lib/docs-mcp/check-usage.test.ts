import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MAX_RESPONSE_CHARS } from './budget';
import { checkUsage, EXTRA_VALUE_EXPORTS, SERVER_SUBPATH_EXPORTS } from './check-usage';
import { listComponentMeta } from './meta';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

describe('checkUsage', () => {
  it('passes valid Todae TSX and CSS with zero issues', () => {
    const code = `
      import { Alert, Button, Field, Label, Tooltip, useTooltip } from '@tounsoo/todae';
      import { Stack } from '@tounsoo/todae/stack';
      import { KO_STRINGS } from '@tounsoo/todae/strings/ko';

      export function Example() {
        const tip = useTooltip();
        return (
          <Stack.Root gap="normal">
            <p>Don't touch this apostrophe in JSX text.</p>
            <Alert.Root tone="critical">Heads up</Alert.Root>
            <Field.Root invalid>
              <Label.Root>Amount</Label.Root>
              <Field.NumberInput placeholder="a > b" />
            </Field.Root>
            <Button.Root {...tip.getTriggerProps()} tooltip={false} variant="acme-outline" aria-label="Help">
              <Button.Icon>?</Button.Icon>
            </Button.Root>
            <Button.Root render={(props) => <a {...props} href="/docs" />}>Docs</Button.Root>
            <Tooltip.Root {...tip.getTooltipProps()}>Hint</Tooltip.Root>
          </Stack.Root>
        );
      }
    `;
    const css = `
      @layer theme, base, todae, components, utilities;
      @import 'tailwindcss';
      @import '@tounsoo/todae/todae.css';
      @import '@tounsoo/todae/tailwind.css';

      @theme inline {
        --color-brand: var(--todae-color-accent-default);
      }

      .card {
        padding: var(--todae-space-4);
        color: var(--todae-color-fg-default);
        background: var(--todae-button-bg-default);
        position-anchor: var(--todae-popover-anchor);
      }
    `;

    const result = checkUsage({ code, css });
    expect(result.ok).toBe(true);
    expect(result.errors).toBe(0);
    expect(result.warnings).toBe(0);
    expect(result.issues).toEqual([]);
  });

  it('catches unknown imports, recipe imports, and invalid server subpath imports', () => {
    const code = `
      import { DataTable, Combobox, NotARealExport, Button } from '@tounsoo/todae';
      import { Button as ServerBtn } from '@tounsoo/todae/stack';
      import { Stack } from '@tounsoo/todae/not-a-subpath';
    `;

    const result = checkUsage({ code });
    expect(result.ok).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rule: 'unknown-import',
          docs: 'recipes/data-table',
          fix: expect.stringContaining('get_recipe'),
        }),
        expect.objectContaining({
          rule: 'unknown-import',
          docs: 'recipes/combobox',
        }),
        expect.objectContaining({
          rule: 'unknown-import',
          message: expect.stringContaining('NotARealExport'),
        }),
        expect.objectContaining({
          rule: 'unknown-import',
          message: expect.stringContaining('@tounsoo/todae/stack'),
        }),
        expect.objectContaining({
          rule: 'unknown-import',
          message: expect.stringContaining('@tounsoo/todae/not-a-subpath'),
        }),
      ]),
    );
    expect(result.nav.next).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ tool: 'get_recipe', arguments: { name: 'data-table' } }),
      ]),
    );
  });

  it('catches bare namespace tags, nested compound namespaces, and unknown compound parts', () => {
    const code = `
      import { Button as Btn, Field, Popover, Tooltip } from '@tounsoo/todae';

      export function Bad() {
        return (
          <>
            <Btn>Save</Btn>
            <Field.Button.Root>Nope</Field.Button.Root>
            <Tooltip.Trigger>Hover</Tooltip.Trigger>
            <Popover.Content>Body</Popover.Content>
            <Field.Input />
          </>
        );
      }
    `;

    const result = checkUsage({ code });
    expect(result.ok).toBe(false);
    expect(result.issues.map((i) => i.rule)).toEqual([
      'bare-namespace',
      'nested-namespace',
      'unknown-part',
      'unknown-part',
      'unknown-part',
    ]);
    expect(result.issues[0]?.message).toContain('Button');
    expect(result.issues[1]?.docs).toBe('composition');
    expect(result.issues[2]?.fix).toContain('useTooltip');
    expect(result.issues[3]?.fix).toContain('usePopover');
    expect(result.issues[4]?.fix).toContain('Field.TextInput');
    expect(result.nav.next[0]).toEqual(
      expect.objectContaining({ tool: 'get_component', arguments: { name: 'Button' } }),
    );
  });

  it('catches prop naming, closed enum prop values, Field typed/hidden/role rules, and Button render/label rules', () => {
    const code = `
      import { Alert, Button, Card, Field, Steps } from '@tounsoo/todae';

      export function Bad() {
        return (
          <>
            <p>Don't stop scanning after apostrophes!</p>
            <Card.Root isDisabled />
            <Alert.Root tone="error">Wrong tone</Alert.Root>
            <Field.Root role="button" isDisabled isInvalid error>
              <Field.TextInput placeholder="a > b" type="number" />
              <Field.TextInput type="date" />
              <Field.TextInput type="hidden" />
            </Field.Root>
            <Steps.Item error />
            <Button.Root render={<a href="/x" />}>Element instead of fn</Button.Root>
            <Button.Root render={(props) => <div {...props} />}>Div target</Button.Root>
            <Button.Root>
              <Button.Icon><svg /></Button.Icon>
            </Button.Root>
          </>
        );
      }
    `;

    const result = checkUsage({ code });
    expect(result.ok).toBe(false);
    const rules = result.issues.map((i) => i.rule);
    expect(rules).toContain('invalid-prop-value');
    expect(rules).toContain('field-role-button');
    expect(rules).toContain('prop-naming');
    expect(rules).toContain('field-number-type');
    expect(rules).toContain('field-hidden-type');
    expect(rules).toContain('invalid-button-render');
    expect(rules).toContain('icon-button-label');

    // Card.Root has no `disabled` prop, so isDisabled should not fire on it.
    expect(result.issues.filter((i) => i.message.includes('Card.Root'))).toEqual([]);
    // Steps.Item genuinely declares `error`, so it must not be flagged.
    expect(result.issues.filter((i) => i.message.includes('Steps.Item'))).toEqual([]);
    // Both invalid Button.Root render usages (JSX element & non-interactive <div>) are caught.
    expect(result.issues.filter((i) => i.rule === 'invalid-button-render')).toHaveLength(2);
    // Field.TextInput type="hidden" recommends useField().getValueInputProps, not a nonexistent part.
    const hiddenIssue = result.issues.find((i) => i.rule === 'field-hidden-type');
    expect(hiddenIssue?.fix).toContain('getValueInputProps');
    // Field.TextInput type="date" points to Field.DateInput.
    const dateIssue = result.issues.find((i) => i.message.includes('type="date"'));
    expect(dateIssue?.fix).toContain('Field.DateInput');
  });

  it('does not suppress JSX checks when only `import type` is present, and ignores comments, strings and TS generics', () => {
    const code = `
      import type { ButtonRootProps } from '@tounsoo/todae';
      // <Button>ignored comment</Button>
      /* <Tooltip.Trigger /> */
      const example = '<Button>ignored string</Button>';
      type Ref = Array<ButtonRootProps>;
      export const x = <Button>Real bare namespace</Button>;
    `;

    const result = checkUsage({ code });
    expect(result.ok).toBe(false);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.rule).toBe('bare-namespace');
  });

  it('catches unknown token CSS vars, @theme without inline, and missing or misordered Tailwind @layer', () => {
    const css = `
      @layer todae, base, utilities;
      @import 'tailwindcss';
      @import '@tounsoo/todae/todae.css';

      @theme {
        --color-accent: var(--todae-color-accent-default);
      }

      .box {
        color: var(--todae-color-accent);
      }
    `;

    const result = checkUsage({ css });
    expect(result.ok).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ rule: 'tailwind-layer-order', severity: 'warning' }),
        expect.objectContaining({ rule: 'tailwind-theme-inline', severity: 'error' }),
        expect.objectContaining({
          rule: 'unknown-token-var',
          severity: 'warning',
          fix: expect.stringContaining('--todae-color-accent-default'),
        }),
      ]),
    );
  });

  it('pages large issue lists within the 40,000-character MCP response budget', () => {
    const code = Array.from({ length: 300 }, () => '<Button>Save</Button>').join('\n');
    const first = checkUsage({ code });
    expect(first.total).toBe(300);
    expect(first.hasMore).toBe(true);
    expect(first.cursor?.offset).toBeGreaterThan(0);
    expect(JSON.stringify(first).length).toBeLessThanOrEqual(MAX_RESPONSE_CHARS);

    const next = checkUsage({ code, offset: first.cursor!.offset });
    expect(next.offset).toBe(first.cursor!.offset);
    expect(next.issues.length).toBeGreaterThan(0);
    expect(JSON.stringify(next).length).toBeLessThanOrEqual(MAX_RESPONSE_CHARS);
  });

  it('rejects empty input and oversized snippets', () => {
    expect(() => checkUsage({})).toThrow(/Pass code, css, or both/);
    expect(() => checkUsage({ code: 'a'.repeat(50_001) })).toThrow(/at most 50000/);
  });

  it('stays in sync with every runtime export in src/index.ts, every server subpath, and every CSS var in tokens.generated.css', () => {
    const indexSource = readFileSync(resolve(ROOT, 'packages/design-system/src/index.ts'), 'utf8');
    const schemaExports = new Set<string>(EXTRA_VALUE_EXPORTS);
    for (const item of listComponentMeta()) {
      const dot = item.name.indexOf('.');
      schemaExports.add(dot > 0 ? item.name.slice(0, dot) : item.name);
    }

    const runtimeExports: string[] = [];
    for (const match of indexSource.matchAll(/^export\s+\{([^}]+)\}\s+from\s+/gm)) {
      for (const raw of match[1]!.split(',')) {
        const spec = raw.trim();
        if (!spec || spec.startsWith('type ')) continue;
        const asMatch = spec.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
        runtimeExports.push(asMatch ? asMatch[2]! : spec);
      }
    }
    expect(runtimeExports.length).toBeGreaterThan(50);
    expect(runtimeExports.filter((name) => !schemaExports.has(name))).toEqual([]);

    // Sync server subpaths against packages/design-system/src/server/*.ts
    const serverDir = resolve(ROOT, 'packages/design-system/src/server');
    const serverFiles = readdirSync(serverDir)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .map((f) => f.slice(0, -3))
      .sort();
    expect(Object.keys(SERVER_SUBPATH_EXPORTS).sort()).toEqual(serverFiles);

    for (const subpath of serverFiles) {
      const src = readFileSync(resolve(serverDir, `${subpath}.ts`), 'utf8');
      const actual: string[] = [];
      for (const match of src.matchAll(/^export\s+\{([^}]+)\}\s+from\s+/gm)) {
        for (const raw of match[1]!.split(',')) {
          const spec = raw.trim();
          if (!spec || spec.startsWith('type ')) continue;
          const asMatch = spec.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
          actual.push(asMatch ? asMatch[2]! : spec);
        }
      }
      expect([...(SERVER_SUBPATH_EXPORTS[subpath] ?? [])].sort(), subpath).toEqual(actual.sort());
    }

    // Sync CSS variables declared in tokens.generated.css
    const generatedCss = readFileSync(resolve(ROOT, 'packages/design-system/src/styles/tokens.generated.css'), 'utf8');
    const declaredVars = [...new Set([...generatedCss.matchAll(/(--todae-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!))];
    expect(declaredVars.length).toBeGreaterThan(200);
    for (let i = 0; i < declaredVars.length; i += 400) {
      const chunk = declaredVars.slice(i, i + 400);
      const cssCheck = checkUsage({ css: chunk.map((v) => `.t{color:var(${v})}`).join('\n') });
      expect(cssCheck.issues).toEqual([]);
    }
  });
});
