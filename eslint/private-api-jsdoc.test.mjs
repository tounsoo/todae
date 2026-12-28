import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';

const root = new URL('..', import.meta.url).pathname;
const eslint = new ESLint({ cwd: root });

async function banned(file, code) {
  const [result] = await eslint.lintText(code, { filePath: `${root}${file}` });
  return result.messages.filter((message) => message.ruleId === 'todae/private-api-jsdoc');
}

test('JSDoc on a published public export is allowed', async () => {
  const messages = await banned(
    'packages/design-system/src/components/Table.tsx',
    '/** A native `table`. */\nexport type TableRootProps = { id?: string };\n',
  );
  assert.equal(messages.length, 0);
});

test('JSDoc on a public type member is allowed', async () => {
  const messages = await banned(
    'packages/design-system/src/components/Table.tsx',
    'export type TableRowProps = {\n  /** Marks the row selected. */\n  selected?: boolean;\n};\n',
  );
  assert.equal(messages.length, 0);
});

test('JSDoc on an internal helper in a tokens module fails (#581)', async () => {
  const messages = await banned(
    'packages/design-system/scripts/tokens/emit-figma.ts',
    '/** Serializes exportFigmaVariables as JSON. */\nexport function emitFigmaVariables() { return ""; }\n',
  );
  assert.equal(messages.length, 1);
  assert.match(messages[0].message, /published library public API/);
  assert.match(messages[0].message, /Remove this comment/);
});

test('JSDoc on a private workspace export fails (#591)', async () => {
  const messages = await banned(
    'apps/bench/src/budget.ts',
    '/** Max gzipped byte budgets enforced in CI. */\nexport const BUNDLE_BUDGETS = {};\n',
  );
  assert.equal(messages.length, 1);
  assert.match(messages[0].message, /Remove this comment/);
});

test('JSDoc on a non-exported helper in a public component file fails', async () => {
  const messages = await banned(
    'packages/design-system/src/components/Button.tsx',
    '/** A Button tip. */\nfunction ButtonTip() { return null; }\nexport const Button = {};\n',
  );
  assert.equal(messages.length, 1);
});

test('JSDoc on a member of an unexported props base in a public file is allowed', async () => {
  const messages = await banned(
    'packages/design-system/src/components/Calendar.tsx',
    'type CalendarSharedProps = {\n  /** The earliest date that can be picked. */\n  min?: string;\n};\nexport type CalendarRootProps = CalendarSharedProps;\n',
  );
  assert.equal(messages.length, 0);
});

test('JSDoc on a compound part of a public namespace export is allowed', async () => {
  const messages = await banned(
    'packages/design-system/src/components/Toast.tsx',
    '/** The toast region. */\nfunction Region() { return null; }\nexport const Toast = { Region };\n',
  );
  assert.equal(messages.length, 0);
});

test('a @type directive is allowed', async () => {
  const messages = await banned('eslint/todae.mjs', '/** @type {import("eslint").ESLint.Plugin} */\nconst plugin = {};\n');
  assert.equal(messages.length, 0);
});

test('a file header on a public entry is allowed', async () => {
  const messages = await banned(
    'packages/design-system/src/test-setup.ts',
    '/** Polyfills for jsdom tests. */\nexport function setupTestEnv() {}\n',
  );
  assert.equal(messages.length, 0);
});

test('JSDoc on an export a public type names is allowed', async () => {
  const messages = await banned(
    'packages/design-system/src/components/numberText.ts',
    '/** Options a commit cannot follow. */\nexport const UNSUPPORTED_FORMAT_OPTIONS = [];\n/** What Intl takes, less UNSUPPORTED_FORMAT_OPTIONS. */\nexport type NumberFormatOptions = Omit<Intl.NumberFormatOptions, (typeof UNSUPPORTED_FORMAT_OPTIONS)[number]>;\n',
  );
  assert.equal(messages.length, 0);
});
