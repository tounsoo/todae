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
