// @vitest-environment node
import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import todaeEslint from './eslint.ts';

function verify(code: string, preset: 'recommended' | 'rsc' = 'recommended') {
  const linter = new Linter({ configType: 'flat' });
  const config = todaeEslint.configs[preset];
  return linter.verify(
    code,
    [
      {
        files: ['**/*.tsx', '**/*.ts'],
        languageOptions: {
          parser: tseslint.parser,
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
        plugins: config.plugins as never,
        rules: config.rules,
      },
    ],
    'Example.tsx',
  );
}

describe('@tounsoo/todae/eslint', () => {
  it('passes valid Todae TSX (including Tailwind utility classes) with zero diagnostics', () => {
    const code = `
      import { useId } from 'react';
      import { Button, Field, Label, Link, Toast } from '@tounsoo/todae';
      import { Stack } from '@tounsoo/todae/stack';

      export function Example() {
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
              render={(props) => {
                const icon = () => <span>*</span>;
                return (
                  <a {...props} href="/docs">
                    {icon()} Docs
                  </a>
                );
              }}
            >
              Docs
            </Button.Root>
            <Link.Root render={(props) => <a {...props} href="/about" />}>About</Link.Root>
            <Toast.Action render={(props) => <a {...props} href="/undo" />}>Undo</Toast.Action>
          </Stack.Root>
        );
      }
    `;

    expect(verify(code, 'recommended')).toEqual([]);
  });

  it('catches bare Todae namespaces (including aliases) and ignores non-Todae components with the same name', () => {
    const bad = `
      import { Button as Btn, Dialog } from '@tounsoo/todae';
      export const x = <><Btn>Save</Btn><Dialog>Body</Dialog></>;
    `;
    const messages = verify(bad);
    expect(messages.map((m) => m.ruleId)).toEqual(['todae/no-bare-namespace', 'todae/no-bare-namespace']);
    expect(messages[0]?.message).toContain('<Btn.Root>');
    expect(messages[1]?.message).toContain('<Dialog.Root>');

    const nonTodae = `
      import { Button } from './local-button';
      export const x = <Button isDisabled render={<div />}>Local</Button>;
    `;
    expect(verify(nonTodae)).toEqual([]);
  });

  it('catches invalid render props across Button.Root, Toast.Action, Drilldown.Trigger, and Link.Root', () => {
    const code = `
      import { Button, Drilldown, Link, Toast } from '@tounsoo/todae';
      export function Bad({ ok }: { ok: boolean }) {
        return (
          <>
            <Button.Root render="a">String</Button.Root>
            <Button.Root render={<a href="/x" />}>Element</Button.Root>
            <Button.Root render={(props) => <div {...props} />}>Div</Button.Root>
            <Button.Root render={(props) => (ok ? <a {...props} href="/x" /> : <span {...props} />)}>Ternary</Button.Root>
            <Toast.Action render={(props) => { return <span {...props} />; }}>Span</Toast.Action>
            <Drilldown.Trigger value="a" render={(props) => <div {...props} />}>Div</Drilldown.Trigger>
            <Link.Root render={(props) => <button {...props} />}>Button in link</Link.Root>
          </>
        );
      }
    `;

    const messages = verify(code);
    expect(messages.map((m) => m.ruleId)).toEqual([
      'todae/no-invalid-render-prop',
      'todae/no-invalid-render-prop',
      'todae/no-invalid-render-prop',
      'todae/no-invalid-render-prop',
      'todae/no-invalid-render-prop',
      'todae/no-invalid-render-prop',
      'todae/no-invalid-render-prop',
    ]);
  });

  it('catches Field.TextInput type="number"|"date"|"time"|"datetime-local"|"hidden"', () => {
    const code = `
      import { Field as F } from '@tounsoo/todae';
      export function Bad() {
        return (
          <>
            <F.TextInput value="" type="number" />
            <F.TextInput value="" type={'date'} />
            <F.TextInput value="" type={\`time\`} />
            <F.TextInput value="" type="datetime-local" />
            <F.TextInput value="" type="hidden" />
            <F.TextInput value="" type="email" />
          </>
        );
      }
    `;

    const messages = verify(code);
    expect(messages).toHaveLength(5);
    expect(messages.every((m) => m.ruleId === 'todae/no-field-typed-input')).toBe(true);
    expect(messages[0]?.message).toContain('<Field.NumberInput>');
    expect(messages[4]?.message).toContain('getValueInputProps');
  });

  it('catches isDisabled, isInvalid, and error on Todae parts that declare disabled/invalid', () => {
    const code = `
      import { Card, Field } from '@tounsoo/todae';
      export function Bad() {
        return (
          <>
            <Card.Root isDisabled />
            <Field.Root isDisabled isInvalid error />
          </>
        );
      }
    `;

    const messages = verify(code);
    expect(messages).toHaveLength(3);
    expect(messages.every((m) => m.ruleId === 'todae/prop-naming')).toBe(true);
  });

  it('suggests server-safe subpaths in rsc preset only outside "use client" modules', () => {
    const serverFile = `
      import { Stack, Text, Button, categoryTone, type StackRootProps } from '@tounsoo/todae';
      export const x = <Stack.Root><Text.Root>{categoryTone(0)}</Text.Root><Button.Root>Go</Button.Root></Stack.Root>;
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
  });
});
