import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MAX_RESPONSE_CHARS } from './budget';
import { checkUsage, EXTRA_VALUE_EXPORTS } from './check-usage';
import { listComponentMeta } from './meta';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

describe('checkUsage', () => {
  it('passes valid Todae TSX and CSS with zero issues', () => {
    const code = `
      import { Alert, Button, Drawer, Field, Label, Link, Tabs, ThemeProvider, Toast, Tooltip, useTooltip } from '@tounsoo/todae';
      import { Stack } from '@tounsoo/todae/stack';
      import { ko } from '@tounsoo/todae/strings/ko';
      import { DataTable } from './components/DataTable';

      export function Example() {
        const tip = useTooltip();
        const ready = 2 > 1;
        // import { FakeAfterComparison } from '@tounsoo/todae';
        return (
          <ThemeProvider appearance="dark">
            <Stack.Root gap="normal">
              <DataTable rows={[]} />
              <p>Don't touch this apostrophe in JSX text.</p>
              <Alert.Root tone="critical">Heads up</Alert.Root>
              <Drawer.Root side="end">Panel</Drawer.Root>
              <Tabs.Root>
                <Tabs.Tab value="general">General</Tabs.Tab>
              </Tabs.Root>
              <Field.Group>
                <Label.Root htmlFor="amount">Amount</Label.Root>
                <Field.Root /* isInvalid */ invalid>
                  <Field.NumberInput id="amount" value={null} placeholder="a > b" />
                </Field.Root>
              </Field.Group>
              <Button.Root {...tip.getTriggerProps()} tooltip={false} variant="acme-outline" aria-label="Help">
                <Button.Icon>?</Button.Icon>
              </Button.Root>
              <Button.Root
                render={(props) => {
                  const badge = () => <span>New</span>;
                  return (
                    <a {...props} href="/docs">
                      {badge()} Docs
                    </a>
                  );
                }}
              >
                Docs
              </Button.Root>
              <Link.Root render={(props) => <a {...props} href="/about" />}>About</Link.Root>
              <Toast.Action variant="acme-outline">Undo</Toast.Action>
              <Tooltip.Root {...tip.getTooltipProps()}>Hint {String(ready)} {ko.close}</Tooltip.Root>
            </Stack.Root>
          </ThemeProvider>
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
    expect(result.issues).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.errors).toBe(0);
    expect(result.warnings).toBe(0);
  });

  it('catches unknown imports, default imports, recipe imports, and invalid server or locale subpath imports', () => {
    const code = `
      import Button from '@tounsoo/todae';
      import { DataTable, Combobox, NotARealExport } from '@tounsoo/todae';
      import { Button as ServerBtn } from '@tounsoo/todae/stack';
      import { Stack } from '@tounsoo/todae/not-a-subpath';
      import { KO_STRINGS } from '@tounsoo/todae/strings/ko';
      import { ja } from '@tounsoo/todae/strings/ja';
    `;

    const result = checkUsage({ code });
    expect(result.ok).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rule: 'unknown-import',
          message: expect.stringContaining('default export'),
        }),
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
        expect.objectContaining({
          rule: 'unknown-import',
          message: expect.stringContaining('KO_STRINGS'),
        }),
        expect.objectContaining({
          rule: 'unknown-import',
          message: expect.stringContaining('@tounsoo/todae/strings/ja'),
        }),
      ]),
    );
  });

  it('catches bare namespace tags, nested compound namespaces, unknown compound parts, and unimported recipe JSX', () => {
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
            <Combobox.Root />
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
      'unknown-import',
    ]);
    expect(result.issues[0]?.message).toContain('Button');
    expect(result.issues[1]?.docs).toBe('composition');
    expect(result.issues[2]?.fix).toContain('useTooltip');
    expect(result.issues[3]?.fix).toContain('usePopover');
    expect(result.issues[4]?.fix).toContain('Field.TextInput');
    expect(result.issues[5]?.docs).toBe('recipes/combobox');
    expect(result.nav.next[0]).toEqual(
      expect.objectContaining({ tool: 'get_component', arguments: { name: 'Button' } }),
    );
  });

  it('catches prop naming, double- and single-quoted closed enums, required props, composition rules, and render props across all render-prop parts', () => {
    const code = `
      import {
        Alert,
        Button,
        Card,
        Checkbox,
        Dialog,
        Drawer,
        Drilldown,
        Field,
        Label,
        Link,
        OptionList,
        Popover,
        Steps,
        Tabs,
        ThemeProvider,
        Toast,
      } from '@tounsoo/todae';

      export function Bad() {
        return (
          <ThemeProvider appearance="midnight">
            <p>Don't stop scanning after apostrophes!</p>
            <Card.Root isDisabled />
            <Alert.Root tone="error">Wrong tone</Alert.Root>
            <Drawer.Root side="left">Single-quoted enum</Drawer.Root>
            <Dialog.Root role="modal">Single-quoted enum</Dialog.Root>
            <Tabs.Tab>Missing value</Tabs.Tab>
            <OptionList.Root>
              <OptionList.Option>Missing value</OptionList.Option>
            </OptionList.Root>
            <Checkbox.Root />
            <Field.Root role="button" isDisabled isInvalid error>
              <Label.Root>Nested label missing htmlFor</Label.Root>
              <Field.Icon side="start">*</Field.Icon>
              <Field.TextInput value="" placeholder="a > b" type="number" />
              <Field.TextInput value="" type="date" />
              <Field.TextInput value="" type="hidden" />
              <Popover.Root {...{}}>Nested popover</Popover.Root>
            </Field.Root>
            <Steps.Item error />
            <Button.Root render="a">String target</Button.Root>
            <Button.Root render={"a"}>Expr string target</Button.Root>
            <Button.Root render={(<a href="/x" />)}>Paren element</Button.Root>
            <Button.Root render={(props) => <div {...props}>Don't break brace scan</div>}>Div target</Button.Root>
            <Toast.Action render={<a href="/x" />}>Toast element</Toast.Action>
            <Drilldown.Trigger value="next" render={(props) => <span {...props} />}>Span target</Drilldown.Trigger>
            <Link.Root render={(props) => <button {...props} />}>Button in link</Link.Root>
            <Button.Root>
              <Button.Icon><svg /></Button.Icon>
            </Button.Root>
          </ThemeProvider>
        );
      }
    `;

    const result = checkUsage({ code });
    expect(result.ok).toBe(false);
    const rules = result.issues.map((i) => i.rule);
    expect(rules).toContain('invalid-prop-value');
    expect(rules).toContain('missing-required-prop');
    expect(rules).toContain('field-role-button');
    expect(rules).toContain('field-adornment-side');
    expect(rules).toContain('field-popover-nesting');
    expect(rules).toContain('field-chrome-only');
    expect(rules).toContain('prop-naming');
    expect(rules).toContain('field-number-type');
    expect(rules).toContain('field-hidden-type');
    expect(rules).toContain('invalid-render-prop');
    expect(rules).toContain('icon-button-label');

    expect(result.issues.some((i) => i.message.includes('ThemeProvider appearance="midnight"'))).toBe(true);
    expect(result.issues.some((i) => i.message.includes('Drawer.Root side="left"'))).toBe(true);
    expect(result.issues.some((i) => i.message.includes('Dialog.Root role="modal"'))).toBe(true);
    expect(result.issues.some((i) => i.message.includes('Tabs.Tab') && i.rule === 'missing-required-prop')).toBe(true);
    expect(result.issues.some((i) => i.message.includes('OptionList.Root') && i.message.includes('"value"'))).toBe(true);
    expect(result.issues.some((i) => i.message.includes('OptionList.Option') && i.rule === 'missing-required-prop')).toBe(true);
    expect(result.issues.some((i) => i.message.includes('Checkbox.Root') && i.message.includes('children'))).toBe(true);
    expect(result.issues.some((i) => i.message.includes('Label.Root') && i.message.includes('"htmlFor"'))).toBe(true);
    expect(result.issues.some((i) => i.message.includes('Label.Root') && i.rule === 'field-chrome-only')).toBe(true);
    expect(result.issues.filter((i) => i.message.includes('Card.Root'))).toEqual([]);
    expect(result.issues.filter((i) => i.message.includes('Steps.Item'))).toEqual([]);
    expect(result.issues.filter((i) => i.rule === 'invalid-render-prop')).toHaveLength(7);

    const hiddenIssue = result.issues.find((i) => i.rule === 'field-hidden-type');
    expect(hiddenIssue?.fix).toContain('getValueInputProps');
    const dateIssue = result.issues.find((i) => i.message.includes('type="date"'));
    expect(dateIssue?.fix).toContain('Field.DateInput');
  });

  it('does not suppress JSX checks when only `import type` is present, and ignores comments, strings and TS generics', () => {
    const code = `
      import type { ButtonRootProps } from '@tounsoo/todae';
      type Ref = Array<ButtonRootProps>;
      // import { FakeAfterGeneric } from '@tounsoo/todae';
      // <Button>ignored comment</Button>
      /* <Tooltip.Trigger /> */
      const example = '<Button>ignored string</Button>';
      export const x = <Button>Real bare namespace</Button>;
    `;

    const result = checkUsage({ code });
    expect(result.ok).toBe(false);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.rule).toBe('bare-namespace');
  });

  it('catches unknown token CSS vars, @theme static/default without inline, and @import url() Tailwind @layer order', () => {
    const css = `
      @layer todae, base, utilities;
      @import url('tailwindcss');
      @import url('@tounsoo/todae/todae.css');

      @theme static {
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

  it('stays in sync with every runtime export in src/index.ts and every CSS var in tokens.generated.css', () => {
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

    const generatedCss = readFileSync(resolve(ROOT, 'packages/design-system/src/styles/tokens.generated.css'), 'utf8');
    const declaredVars = [...new Set([...generatedCss.matchAll(/(--todae-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!))];
    expect(declaredVars.length).toBeGreaterThan(200);
    for (let i = 0; i < declaredVars.length; i += 400) {
      const chunk = declaredVars.slice(i, i + 400);
      const cssCheck = checkUsage({ css: chunk.map((v) => `.t{color:var(${v})}`).join('\n') });
      expect(cssCheck.issues).toEqual([]);
    }

    const eslintImport = checkUsage({
      code: `import todae from '@tounsoo/todae/eslint';\nexport default [todae.configs.recommended];`,
    });
    expect(eslintImport.issues).toEqual([]);

    const stylelintImport = checkUsage({
      code: `import { createConfig } from '@tounsoo/todae/stylelint';\nexport default createConfig({ catalog: './tokens.catalog.json' });`,
    });
    expect(stylelintImport.issues).toEqual([]);
  });
});
