// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import todaeEslint from './eslint.ts';

function verify(code: string, preset: 'recommended' | 'rsc' = 'recommended') {
  const linter = new Linter({ configType: 'flat' });
  return linter.verify(
    code,
    [
      {
        files: ['**/*.tsx', '**/*.ts'],
        languageOptions: {
          parser: tseslint.parser,
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
      },
      todaeEslint.configs[preset],
    ],
    'Example.tsx',
  );
}

describe('@tounsoo/todae/eslint', () => {
  it('passes valid Todae TSX (including Tailwind utility classes) with zero diagnostics', () => {
    const code = `
      import { useId } from 'react';
      import { Button, Contents, Field, Label, Link, Menu, Nav, Toast } from '@tounsoo/todae';
      import { Stack } from '@tounsoo/todae/stack';

      export function Example({ href }: { href?: string }) {
        const id = useId();
        return (
          <Stack.Root className="gap-4 bg-surface-primary p-4">
            <Field.Group>
              <Label.Root htmlFor={id}>Amount</Label.Root>
              <Field.Root disabled invalid>
                <Field.NumberInput id={id} value={null} />
              </Field.Root>
            </Field.Group>
            <Button.Root
              className="rounded-md bg-accent-default text-fg-on-accent"
              render={href ? (props) => <a {...props} href={href} /> : undefined}
            >
              Docs
            </Button.Root>
            <Button.Root
              render={(props) => {
                const icon = () => <span>*</span>;
                return (
                  <a {...props} href="/docs">
                    {icon()} Docs
                  </a>
                );
              }}
            >
              Nested
            </Button.Root>
            <Link.Root render={(props) => <a {...props} href="/about" />}>About</Link.Root>
            <Nav.Link render={(props) => <a {...props} href="/nav" />}>Nav</Nav.Link>
            <Contents.Link render={(props) => <a {...props} href="#top" />}>Top</Contents.Link>
            <Menu.Item render={(props) => <div {...props} />}>Item</Menu.Item>
            <Toast.Action render={(props) => <a {...props} href="/undo" />}>Undo</Toast.Action>
          </Stack.Root>
        );
      }
    `;

    expect(verify(code, 'recommended')).toEqual([]);
  });

  it('catches bare Todae namespaces across aliases, string specifiers, and namespace imports', () => {
    const bad = `
      import { Button as Btn, "Dialog" as Dlg } from '@tounsoo/todae';
      import * as Todae from '@tounsoo/todae';
      import { Stack } from '@tounsoo/todae/stack';
      export const x = (
        <>
          <Btn>Save</Btn>
          <Dlg>Body</Dlg>
          <Todae.Button>Ns</Todae.Button>
          <Stack>List</Stack>
        </>
      );
    `;
    const messages = verify(bad);
    expect(messages.map((m) => m.ruleId)).toEqual([
      'todae/no-bare-namespace',
      'todae/no-bare-namespace',
      'todae/no-bare-namespace',
      'todae/no-bare-namespace',
    ]);
    expect(messages[0]?.message).toContain('<Btn.Root>');
    expect(messages[1]?.message).toContain('<Dlg.Root>');
    expect(messages[2]?.message).toContain('<Todae.Button.Root>');
    expect(messages[3]?.message).toContain('<Stack.Root>');

    const nonTodae = `
      import { Button } from './local-button';
      export const x = <Button isDisabled render={<div />}>Local</Button>;
    `;
    expect(verify(nonTodae)).toEqual([]);
  });

  it('catches invalid render props across all render-prop parts and AST shapes', () => {
    const code = `
      import { Button, Contents, Drilldown, Link, Menu, Nav, Toast } from '@tounsoo/todae';
      import * as Todae from '@tounsoo/todae';
      export function Bad({ ok, href }: { ok: boolean; href?: string }) {
        return (
          <>
            <Button.Root render>Shorthand</Button.Root>
            <Button.Root render="a">String</Button.Root>
            <Button.Root render={<a href="/x" />}>Element</Button.Root>
            <Button.Root render={href ? <a href={href} /> : undefined}>CondElement</Button.Root>
            <Button.Root render={href ? (props) => <div {...props} /> : undefined}>CondDiv</Button.Root>
            <Button.Root render={(props) => <div {...props} /> || <a {...props} />}>LogicalOr</Button.Root>
            <Button.Root render={(props) => (ok ? <div {...props} /> : <div {...props} />)}>BothDiv</Button.Root>
            <Button.Root render={(props) => <><a {...props} /></>}>FragButton</Button.Root>
            <Menu.Item render={(props) => <><span {...props} /></>}>FragMenu</Menu.Item>
            <Toast.Action render={(props) => { return <span {...props} />; }}>Span</Toast.Action>
            <Drilldown.Trigger value="a" render={(props) => <div {...props} />}>Div</Drilldown.Trigger>
            <Link.Root render={(props) => <button {...props} />}>Button in link</Link.Root>
            <Nav.Link render={(props) => <div {...props} />}>Div in nav</Nav.Link>
            <Contents.Link render={(props) => <span {...props} />}>Span in contents</Contents.Link>
            <Todae.Button.Root render={<div />}>NsRender</Todae.Button.Root>
          </>
        );
      }
    `;

    const messages = verify(code);
    expect(messages.every((m) => m.ruleId === 'todae/no-invalid-render-prop')).toBe(true);
    expect(messages).toHaveLength(16);
    const bothDivMessages = messages.filter((m) => m.line === 13);
    expect(bothDivMessages).toHaveLength(2);
    expect(bothDivMessages[0]?.column).not.toBe(bothDivMessages[1]?.column);
  });

  it('catches Field.TextInput invalid types and ignores Object.prototype keys', () => {
    const code = `
      import { Field as F } from '@tounsoo/todae';
      import * as Todae from '@tounsoo/todae';
      export function Bad() {
        return (
          <>
            <F.TextInput value="" type="number" />
            <F.TextInput value="" type="NUMBER" />
            <F.TextInput value="" type={'date'} />
            <F.TextInput value="" type={\`time\`} />
            <F.TextInput value="" type="datetime-local" />
            <Todae.Field.TextInput value="" type="hidden" />
            <F.TextInput value="" type="email" />
            <F.TextInput value="" type="toString" />
            <F.TextInput value="" type="constructor" />
          </>
        );
      }
    `;

    const messages = verify(code);
    expect(messages).toHaveLength(6);
    expect(messages.every((m) => m.ruleId === 'todae/no-field-typed-input')).toBe(true);
    expect(messages[0]?.message).toContain('<Field.NumberInput>');
    expect(messages[5]?.message).toContain('getValueInputProps');
  });

  it('catches isDisabled, isInvalid, and error on named and namespace-imported Todae parts', () => {
    const code = `
      import { Card, Field } from '@tounsoo/todae';
      import * as Todae from '@tounsoo/todae';
      export function Bad() {
        return (
          <>
            <Card.Root isDisabled />
            <Field.Root isDisabled isInvalid error />
            <Todae.Field.Root isDisabled />
          </>
        );
      }
    `;

    const messages = verify(code);
    expect(messages).toHaveLength(4);
    expect(messages.every((m) => m.ruleId === 'todae/prop-naming')).toBe(true);
  });

  it('suggests server-safe subpaths in rsc preset only outside "use client" modules and covers every src/server export', () => {
    const serverFile = `
      import { Stack, "Text" as T, Button, categoryTone, type StackRootProps } from '@tounsoo/todae';
      export const x = <Stack.Root><T.Root>{categoryTone(0)}</T.Root><Button.Root>Go</Button.Root></Stack.Root>;
      export type P = StackRootProps;
    `;
    const rscMessages = verify(serverFile, 'rsc');
    expect(rscMessages.map((m) => m.ruleId)).toEqual([
      'todae/prefer-server-entry',
      'todae/prefer-server-entry',
      'todae/prefer-server-entry',
    ]);
    expect(rscMessages[0]?.message).toContain('@tounsoo/todae/stack');
    expect(rscMessages[1]?.message).toContain('@tounsoo/todae/text');
    expect(rscMessages[2]?.message).toContain('@tounsoo/todae/badge');

    expect(verify(serverFile, 'recommended')).toEqual([]);

    const clientFile = `
      'use client';
      import { Stack, Text } from '@tounsoo/todae';
      export const x = <Stack.Root><Text.Root>Hi</Text.Root></Stack.Root>;
    `;
    expect(verify(clientFile, 'rsc')).toEqual([]);

    const serverDir = join(import.meta.dirname, '../src/server');
    const exportedNames: string[] = [];
    for (const file of readdirSync(serverDir).filter((f) => f.endsWith('.ts'))) {
      const source = readFileSync(join(serverDir, file), 'utf8');
      for (const match of source.matchAll(/export\s+\{([^}]+)\}/g)) {
        for (const raw of match[1]!.split(',')) {
          const spec = raw.trim();
          if (!spec || spec.startsWith('type ')) continue;
          exportedNames.push(spec);
        }
      }
    }
    const allServerImports = `import { ${exportedNames.join(', ')} } from '@tounsoo/todae';\nexport const all = [${exportedNames.join(', ')}];`;
    expect(verify(allServerImports, 'rsc')).toHaveLength(exportedNames.length);
  });

  it('tracks namespace and named part imports from @tounsoo/todae/field', () => {
    const code = `
      import * as Field from '@tounsoo/todae/field';
      import { Root as FieldRoot, TextInput } from '@tounsoo/todae/field';
      export function Bad() {
        return (
          <>
            <Field />
            <Field.Root isDisabled />
            <Field.TextInput value="" type="number" />
            <FieldRoot isInvalid />
            <TextInput value="" type="date" />
          </>
        );
      }
    `;
    const messages = verify(code);
    expect(messages.map((m) => m.ruleId)).toEqual([
      'todae/no-bare-namespace',
      'todae/prop-naming',
      'todae/no-field-typed-input',
      'todae/prop-naming',
      'todae/no-field-typed-input',
    ]);
    expect(messages[0]?.message).toContain('<Field.Root>');
  });
});
