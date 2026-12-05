import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkAgentDocDupes } from './agent-doc-dupes.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirs = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempRepo(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-doc-dupes-'));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files)) {
    const full = path.join(dir, name);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, text);
  }
  return dir;
}

// The real past mistake: AGENTS.md (Repo lines) and CONTRIBUTING.md (Deploy the docs) at 57ef6b6 both carried
// this sentence word for word, so a change to the draft preview rule had to find both.
const DRAFT =
  'A draft gets none: Gate skips the deploy with a notice and the job still passes, and marking the pull request ready deploys one at once.';

describe('checkAgentDocDupes on this checkout', () => {
  it('finds no sentence stated in two agent docs', () => {
    assert.deepEqual(checkAgentDocDupes(repoRoot), []);
  });
});

describe('checkAgentDocDupes', () => {
  it('fails on the draft preview sentence AGENTS.md and CONTRIBUTING.md both carried at 57ef6b6', () => {
    const root = tempRepo({
      'AGENTS.md': `- Push builds a preview: yes, once the pull request is ready for review. ${DRAFT}\n`,
      'CONTRIBUTING.md': `## Deploy\n\n- **Pull requests** that are ready for review get a preview deployment. ${DRAFT}\n`,
    });
    const problems = checkAgentDocDupes(root);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^AGENTS\.md:1 and CONTRIBUTING\.md:3 state the same sentence/);
    assert.match(problems[0], /Keep it in one file and link to it from the other/);
  });

  it('catches a near copy, not only an exact one', () => {
    const root = tempRepo({
      'AGENTS.md': 'Run the package build before the unit tests in a fresh checkout, because the docs unit tests import the built package.\n',
      'CONTRIBUTING.md': 'The docs unit tests import the built package, so run the package build before the unit tests in a fresh checkout.\n',
    });
    assert.equal(checkAgentDocDupes(root).length, 1);
  });

  it('passes two sentences on the same topic that say different things', () => {
    const root = tempRepo({
      'AGENTS.md': 'A design token changes only when Ben approves that change in his own message, and never otherwise.\n',
      'CONTRIBUTING.md': 'After an approved token change, run the token build and commit every generated file it writes.\n',
    });
    assert.deepEqual(checkAgentDocDupes(root), []);
  });

  it('ignores short sentences, code, a repeat inside one file, and decisions', () => {
    const root = tempRepo({
      'AGENTS.md': 'Run `pnpm check`.\n\n```sh\npnpm build:ds && pnpm test && pnpm schema && pnpm lint && pnpm typecheck && pnpm stylelint\n```\n',
      'CONTRIBUTING.md': `Run \`pnpm check\`.\n\n\`\`\`sh\npnpm build:ds && pnpm test && pnpm schema && pnpm lint && pnpm typecheck && pnpm stylelint\n\`\`\`\n\n${DRAFT}\n\n${DRAFT}\n`,
      'docs/decisions/0001-x.md': `${DRAFT}\n`,
    });
    assert.deepEqual(checkAgentDocDupes(root), []);
  });
});
