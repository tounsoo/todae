import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkArchitectureDocSync } from './architecture-doc-sync.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirs = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempRepo(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'architecture-doc-sync-'));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files)) {
    const full = path.join(dir, name);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, text);
  }
  return dir;
}

const synced = {
  'ARCHITECTURE.md': [
    '## Tokens',
    '',
    '- **The token build lives in `scripts/tokens/`.** `shared.ts` and `emit-figma.ts`. `scripts/tokens-builder.ts` is the published `tokens-builder` entry and exports only what companies use: `buildCompanyTokens` and `exportFigmaVariables` and their types.',
    '',
    '## Tests',
    '',
    '- **Browser performance is measured on demand; bundle-size budgets run in CI.** `apps/bench/src/budget.test.ts`.',
    '',
    '## Docs',
    '',
    '- Themes appear only inside the Playground and the A2UI live sandbox, through `ThemeProvider` overrides.',
    '',
    '## Releases',
    '',
    '- `tsconfig.scripts.json` compiles only the bin, `tokens-builder`, `eslint` and `stylelint`.',
    '',
  ].join('\n'),
  'CONTRIBUTING.md': '- `pnpm bundle:check` runs in CI. `pnpm bench` is not part of CI.\n',
  'package.json': JSON.stringify({ scripts: { test: 'pnpm -r --if-present test' } }),
  'apps/bench/package.json': JSON.stringify({ scripts: { test: 'vitest run' } }),
  'apps/bench/src/budget.test.ts': 'export {};\n',
  'packages/design-system/tsconfig.scripts.json': JSON.stringify({
    include: ['scripts/build-tokens.ts', 'scripts/tokens-builder.ts', 'scripts/eslint.ts', 'scripts/stylelint.ts'],
  }),
  'packages/design-system/scripts/tokens/shared.ts': 'export {};\n',
  'packages/design-system/scripts/tokens/emit-figma.ts': 'export {};\n',
  'packages/design-system/scripts/tokens-builder.ts':
    'export { buildCompanyTokens } from "./tokens/build.ts";\nexport { exportFigmaVariables } from "./tokens/emit-figma.ts";\n',
  'apps/docs/components/Playground.tsx': '<ThemeProvider overrides={preset} />\n',
  'apps/docs/components/A2uiSandbox.tsx': '<ThemeProvider overrides={overrides} />\n',
};

describe('checkArchitectureDocSync on this checkout', () => {
  it('finds ARCHITECTURE.md and CONTRIBUTING.md in sync with the code', () => {
    assert.deepEqual(checkArchitectureDocSync(repoRoot), []);
  });
});

describe('checkArchitectureDocSync on the real past mistakes', () => {
  it('fails when tsconfig.scripts.json gains eslint.ts and ARCHITECTURE.md still names only the bin and tokens-builder (#579)', () => {
    const root = tempRepo({
      ...synced,
      'ARCHITECTURE.md': synced['ARCHITECTURE.md'].replace(
        '`tsconfig.scripts.json` compiles only the bin, `tokens-builder`, `eslint` and `stylelint`.',
        '`tsconfig.scripts.json` compiles only the bin and `tokens-builder`.',
      ),
    });
    const problems = checkArchitectureDocSync(root);
    assert.match(problems.join('\n'), /includes scripts\/eslint\.ts/);
    assert.match(problems.join('\n'), /includes scripts\/stylelint\.ts/);
    assert.match(problems[0], /Update that sentence/);
  });

  it('fails when emit-figma.ts and exportFigmaVariables land without ARCHITECTURE.md §Tokens (#581)', () => {
    const root = tempRepo({
      ...synced,
      'ARCHITECTURE.md': synced['ARCHITECTURE.md']
        .replace(' `shared.ts` and `emit-figma.ts`.', ' `shared.ts`.')
        .replace('`buildCompanyTokens` and `exportFigmaVariables`', '`buildCompanyTokens`'),
    });
    const problems = checkArchitectureDocSync(root);
    assert.match(problems.join('\n'), /does not name `emit-figma\.ts`/);
    assert.match(problems.join('\n'), /leaves out `exportFigmaVariables`/);
  });

  it('fails when A2uiSandbox applies ThemeProvider overrides and ARCHITECTURE.md still says Playground only (#586)', () => {
    const root = tempRepo({
      ...synced,
      'ARCHITECTURE.md': synced['ARCHITECTURE.md'].replace(
        'Themes appear only inside the Playground and the A2UI live sandbox',
        'Themes appear only inside the Playground',
      ),
    });
    const problems = checkArchitectureDocSync(root);
    assert.match(problems.join('\n'), /A2uiSandbox\.tsx passes ThemeProvider overrides/);
    assert.match(problems.join('\n'), /A2UI live sandbox/);
  });

  it('fails when bundle budgets run in CI and the docs still say bench is never run in CI (#591)', () => {
    const root = tempRepo({
      ...synced,
      'ARCHITECTURE.md': synced['ARCHITECTURE.md'].replace(
        '- **Browser performance is measured on demand; bundle-size budgets run in CI.** `apps/bench/src/budget.test.ts`.',
        '- **Performance is measured on demand, not in CI.** `apps/bench`.',
      ),
      'CONTRIBUTING.md': '- `pnpm bench` measures performance. It is not part of CI or this list.\n',
    });
    const problems = checkArchitectureDocSync(root);
    assert.match(problems.join('\n'), /ARCHITECTURE\.md §Tests still says bench or performance is not in CI/);
    assert.match(problems.join('\n'), /CONTRIBUTING\.md still says bench is not part of CI/);
  });
});
