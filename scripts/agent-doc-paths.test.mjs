import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkAgentDocPaths } from './agent-doc-paths.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirs = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempRepo(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-doc-paths-'));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files)) {
    const full = path.join(dir, name);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, text);
  }
  return dir;
}

const layout = {
  'packages/design-system/scripts/meta-types.test.ts': 'x\n',
  'packages/design-system/src/index.ts': 'x\n',
  'packages/design-system/src/components/pickerDone.ts': 'x\n',
  'packages/design-system/schema/components.json': 'x\n',
  'apps/docs/examples/badge/BadgeTones.tsx': 'x\n',
  'apps/docs/app/(en)/badge/page.mdx': 'x\n',
  'scripts/check-self.mjs': 'x\n',
};

describe('checkAgentDocPaths on this checkout', () => {
  it('finds every repo path an agent doc names', () => {
    assert.deepEqual(checkAgentDocPaths(repoRoot), []);
  });
});

describe('checkAgentDocPaths', () => {
  // The real past mistake: CONTRIBUTING.md before c8137bf (#511) named a meta-types test at the repo root.
  it('fails on the path CONTRIBUTING.md named before #511', () => {
    const root = tempRepo({
      ...layout,
      'CONTRIBUTING.md':
        "The generator reads `packages/design-system/src/**/*.meta.ts` and writes `packages/design-system/schema/components.json`. Commit that file. Running `pnpm schema` again must leave no diff. `pnpm test` also runs `scripts/meta-types.test.ts`, which fails when a meta prop's name, type, `required` or literal default disagrees with the TypeScript types.\n",
    });
    const problems = checkAgentDocPaths(root);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^CONTRIBUTING\.md:1: names `scripts\/meta-types\.test\.ts`, which does not exist/);
    assert.match(problems[0], /Fix the path or drop the sentence/);
  });

  it('passes the path #511 fixed it to', () => {
    const root = tempRepo({
      ...layout,
      'CONTRIBUTING.md': '`pnpm test` also runs `packages/design-system/scripts/meta-types.test.ts`.\n',
    });
    assert.deepEqual(checkAgentDocPaths(root), []);
  });

  it('resolves a path from the package or the docs app, as CONTRIBUTING.md and ARCHITECTURE.md write them', () => {
    const root = tempRepo({
      ...layout,
      'ARCHITECTURE.md': 'Exports go in `src/index.ts`, beside `components/pickerDone.ts`. See `examples/badge/BadgeTones.tsx`.\n',
    });
    assert.deepEqual(checkAgentDocPaths(root), []);
  });

  it('follows a relative link whose target has parentheses', () => {
    const root = tempRepo({
      ...layout,
      'GLOSSARY.md': 'See [Badge](apps/docs/app/(en)/badge/page.mdx) and [gone](apps/docs/app/(en)/nope/page.mdx).\n',
    });
    const problems = checkAgentDocPaths(root);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^GLOSSARY\.md:1: names `apps\/docs\/app\/\(en\)\/nope\/page\.mdx`/);
  });

  it('checks skills, playbooks and Cursor rules too', () => {
    const root = tempRepo({
      ...layout,
      '.cursor/skills/verify/SKILL.md': 'Baselines live in `apps/docs/visual/baselines`.\n',
      '.agents/playbooks/x.md': 'Run `scripts/check-self.mjs`.\n',
    });
    const problems = checkAgentDocPaths(root);
    assert.deepEqual(problems.map((p) => p.split(':').slice(0, 2).join(':')), ['.cursor/skills/verify/SKILL.md:1']);
  });

  it('skips placeholders, a path the sentence says is not used, and one it says is removed', () => {
    const root = tempRepo({
      ...layout,
      'AGENTS.md': [
        'ADRs are `docs/decisions/`, not `docs/adr/`.',
        'Add `docs/decisions/NNNN-short-slug.md` and `src/components/<Name>.tsx`, or anything under `src/…`.',
        '`scripts/old.mjs` is removed.',
        'A test fails while `.changeset/pre.json` exists.',
        '_Avoid_: `docs/adr/` (decisions live only in `docs/decisions/`)',
        '',
      ].join('\n'),
      'docs/decisions/README.md': 'x\n',
    });
    assert.deepEqual(checkAgentDocPaths(root), []);
  });

  it('leaves decisions to decision-paths', () => {
    const root = tempRepo({ ...layout, 'docs/decisions/0001-x.md': '`scripts/gone.mjs`\n' });
    assert.deepEqual(checkAgentDocPaths(root), []);
  });
});
