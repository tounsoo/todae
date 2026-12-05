import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkNoMajorRelease } from './no-major-release.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirs = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempRepo(version, changesets) {
  const dir = mkdtempSync(path.join(tmpdir(), 'no-major-'));
  dirs.push(dir);
  mkdirSync(path.join(dir, 'packages/design-system'), { recursive: true });
  mkdirSync(path.join(dir, '.changeset'), { recursive: true });
  writeFileSync(path.join(dir, 'packages/design-system/package.json'), JSON.stringify({ name: '@tounsoo/todae', version }));
  writeFileSync(path.join(dir, '.changeset/README.md'), '# Changesets\n');
  for (const [name, text] of Object.entries(changesets)) writeFileSync(path.join(dir, '.changeset', name), text);
  return dir;
}

describe('checkNoMajorRelease on this checkout', () => {
  it('finds no major changeset and a 0.x package', () => {
    assert.deepEqual(checkNoMajorRelease(repoRoot), []);
  });
});

describe('checkNoMajorRelease', () => {
  it('fails a major changeset for the package, which would release 1.0.0', () => {
    const root = tempRepo('0.13.0', { 'brave-owls.md': "---\n'@tounsoo/todae': major\n---\n\nDrop Foo.\n" });
    const problems = checkNoMajorRelease(root);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^\.changeset\/brave-owls\.md bumps @tounsoo\/todae major/);
    assert.match(problems[0], /Use minor for a breaking change/);
  });

  it('passes patch, minor and empty changesets', () => {
    const root = tempRepo('0.13.0', {
      'a.md': '---\n"@tounsoo/todae": patch\n---\n\nFix.\n',
      'b.md': "---\n'@tounsoo/todae': minor\n---\n\nBreak.\n",
      'c.md': '---\n---\n',
    });
    assert.deepEqual(checkNoMajorRelease(root), []);
  });

  it('fails a package version at 1.0.0 or above', () => {
    const root = tempRepo('1.0.0', {});
    assert.match(checkNoMajorRelease(root)[0] ?? '', /packages\/design-system\/package\.json is at 1\.0\.0/);
  });
});
