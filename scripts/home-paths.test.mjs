import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkHomePaths, homeFiles } from './home-paths.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirs = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'home-paths-'));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files)) {
    const full = path.join(dir, name);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, text);
  }
  return dir;
}

// Home's main after its commit 16bf1923 folded the review and CI playbooks into one file.
const HOME = new Set(['AGENTS.md', 'playbooks/pull-request.md', 'standards/git.md', 'standards/pull-requests.md', 'standards/self-correcting.md']);

describe('home-paths', () => {
  it('finds no dangling home path in this checkout', () => {
    const home = homeFiles(repoRoot);
    if (home === null) return;
    assert.deepEqual(checkHomePaths(repoRoot, home.files), []);
  });

  it('fails the real past mistake: AGENTS.md named two home playbooks after home deleted them', () => {
    // AGENTS.md lines 21 and 39 at 6db0d132^, word for word, after home's 16bf1923 removed both files.
    const root = tempDir({
      'AGENTS.md': [
        '# Agent notes',
        ...Array(19).fill(''),
        '- `playbooks/review-before-pr.md` and `playbooks/waiting-on-ci.md`. The **Repo lines** below fill those in ([0016](docs/decisions/0016-shared-agent-rules-live-in-home.md)).',
        ...Array(17).fill(''),
        "These fill the **Repo lines** in home's `playbooks/review-before-pr.md` and `playbooks/waiting-on-ci.md`. [0016](docs/decisions/0016-shared-agent-rules-live-in-home.md) records why the copies are not in this repo.",
        '',
      ].join('\n'),
    });
    const problems = checkHomePaths(root, HOME);
    assert.equal(problems.length, 4);
    assert.match(problems[0], /^AGENTS\.md:21: names home's `playbooks\/review-before-pr\.md`, which home's main does not have\./);
    assert.match(problems[3], /^AGENTS\.md:39: names home's `playbooks\/waiting-on-ci\.md`/);
  });

  it('passes once the doc names the file that replaced them', () => {
    const root = tempDir({ 'AGENTS.md': "These fill the **Repo lines** in home's `playbooks/pull-request.md`.\n" });
    assert.deepEqual(checkHomePaths(root, HOME), []);
  });

  it('checks links into tounsoo/home, with or without an anchor', () => {
    const root = tempDir({
      'CONTRIBUTING.md': [
        "Home's [standard](https://github.com/tounsoo/home/blob/main/standards/self-correcting.md#rows).",
        "Home's [old CI playbook](https://github.com/tounsoo/home/blob/main/playbooks/waiting-on-ci.md).",
        'The [home repo](https://github.com/tounsoo/home) itself.',
        '',
      ].join('\n'),
    });
    assert.deepEqual(checkHomePaths(root, HOME), [
      "CONTRIBUTING.md:2: names home's `playbooks/waiting-on-ci.md`, which home's main does not have. Point at the file that replaced it or drop the sentence.",
    ]);
  });

  it('covers decisions, skills and Cursor docs, and skips struck text and placeholders', () => {
    const root = tempDir({
      'docs/decisions/0016-x.md': 'Read ~~`playbooks/review-before-pr.md`~~ `playbooks/pull-request.md` and `standards/missing.md`.\n',
      '.claude/skills/verify/SKILL.md': 'Follow `standards/<name>.md` and `playbooks/gone.md`.\n',
      '.cursor/rules/x.mdc': 'See `standards/git.md`.\n',
    });
    assert.deepEqual(checkHomePaths(root, HOME), [
      ".claude/skills/verify/SKILL.md:1: names home's `playbooks/gone.md`, which home's main does not have. Point at the file that replaced it or drop the sentence.",
      "docs/decisions/0016-x.md:1: names home's `standards/missing.md`, which home's main does not have. Point at the file that replaced it or drop the sentence.",
    ]);
  });

  it("reads home's files from the origin/main of a checkout that TODAE_HOME names", () => {
    const home = tempDir({ 'standards/git.md': 'x\n' });
    const git = (...args) => execFileSync('git', ['-C', home, ...args], { stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '--allow-empty', '-m', 'empty');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('add', '-A');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'local only');
    const found = homeFiles(repoRoot, { TODAE_HOME: home });
    assert.equal(found.ref, 'origin/main');
    assert.deepEqual([...found.files], []);
  });

  it('returns null when no home checkout exists', () => {
    const missing = path.join(tmpdir(), 'no-such-home');
    assert.equal(homeFiles(tempDir({}), {}, [missing, tempDir({})]), null);
  });
});
