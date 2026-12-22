import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkTokenApi } from './api-check.ts';
import {
  auditTokenApiHistory,
  formatTokenApiBreak,
  formatTokenApiSnapshot,
  parseTokenApiApprovals,
  parseTokenApiInput,
  parseTokenApiSnapshot,
  removalFailure,
  removedPublicTokenPaths,
  tokenApiSnapshot,
  type TokenApiEntry,
  type TokenApiSnapshot,
} from './api.ts';

const script = join(import.meta.dirname, '../check-token-api.ts');
const snapshotPath = join('packages', 'design-system', 'tokens', 'api.json');
const approvalsPath = join('packages', 'design-system', 'tokens', 'api-approved-removals.json');
const gitEnv = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Todae Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Todae Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
};

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

function snapshot(tokens: TokenApiEntry[]): TokenApiSnapshot {
  return { version: 1, tokens };
}

function git(cwd: string, args: string[]): string {
  return execFileSync('git', ['-c', 'commit.gpgsign=false', ...args], {
    cwd,
    env: { ...gitEnv, GIT_EDITOR: 'true', GIT_MERGE_AUTOEDIT: 'no' },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

async function repo(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'token-api-'));
  roots.push(root);
  git(root, ['init', '-b', 'main']);
  return root;
}

async function commitSnapshot(root: string, tokens: TokenApiEntry[], message: string): Promise<string> {
  const file = join(root, snapshotPath);
  await mkdir(join(root, 'packages', 'design-system', 'tokens'), { recursive: true });
  await writeFile(file, formatTokenApiSnapshot(tokenApiSnapshot(tokens)));
  git(root, ['add', snapshotPath]);
  git(root, ['commit', '-m', message]);
  return git(root, ['rev-parse', 'HEAD']).trim();
}

function check(root: string, base: string, head: string): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', '--no-warnings=ExperimentalWarning', script, '--base', base, '--head', head],
      { cwd: root, encoding: 'utf8' },
    );
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    return output(error);
  }
}

function output(error: unknown): { status: number; stdout: string; stderr: string } {
  if (typeof error !== 'object' || error === null) return { status: 1, stdout: '', stderr: String(error) };
  const status = 'status' in error && typeof error.status === 'number' ? error.status : 1;
  const stdout = 'stdout' in error && typeof error.stdout === 'string' ? error.stdout : '';
  const stderr = 'stderr' in error && typeof error.stderr === 'string' ? error.stderr : '';
  return { status, stdout, stderr };
}

describe('public token API snapshot', () => {
  it('keeps one type per path, sorted by path', () => {
    const api = tokenApiSnapshot([
      { path: 'separator.color', type: 'color' },
      { path: 'separator.color', type: 'color' },
      { path: 'button.bg.default', type: 'color' },
    ]);
    expect(api.tokens.map((token) => token.path)).toEqual(['button.bg.default', 'separator.color']);
    expect(formatTokenApiSnapshot(api)).toBe(
      `${JSON.stringify({ version: 1, tokens: [{ path: 'button.bg.default', type: 'color' }, { path: 'separator.color', type: 'color' }] }, null, 2)}\n`,
    );
  });

  it('rejects two types for one path', () => {
    expect(() => tokenApiSnapshot([{ path: 'separator.color', type: 'color' }, { path: 'separator.color', type: 'dimension' }])).toThrow(
      /separator\.color/,
    );
  });

  it('treats a dropped path as a removal and an added path as allowed', () => {
    const base = snapshot([
      { path: 'button.bg.default', type: 'color' },
      { path: 'separator.color', type: 'color' },
    ]);
    const added = snapshot([
      { path: 'button.bg.default', type: 'color' },
      { path: 'separator.color', type: 'color' },
      { path: 'separator.inset', type: 'dimension' },
    ]);
    const renamed = snapshot([
      { path: 'button.bg.default', type: 'color' },
      { path: 'separator.ink', type: 'color' },
    ]);
    const restored = snapshot([
      { path: 'button.bg.default', type: 'color' },
      { path: 'separator.color', type: 'color' },
      { path: 'separator.ink', type: 'color' },
    ]);
    expect(removedPublicTokenPaths(base, added)).toEqual([]);
    expect(removedPublicTokenPaths(base, renamed)).toEqual(['separator.color']);
    expect(auditTokenApiHistory([base, renamed, restored])).toEqual([{ kind: 'removed', path: 'separator.color' }]);
  });

  it('flags a type change between snapshots', () => {
    const before = snapshot([{ path: 'separator.thickness', type: 'dimension' }]);
    const after = snapshot([{ path: 'separator.thickness', type: 'color' }]);
    const change = { kind: 'retyped' as const, path: 'separator.thickness', from: 'dimension', to: 'color' };
    expect(auditTokenApiHistory([before, after])).toEqual([change]);
    expect(formatTokenApiBreak(change)).toBe('- separator.thickness (dimension → color)');
  });

  it('rejects an approval note that is empty', () => {
    expect(() => parseTokenApiApprovals({ version: 1, removals: [{ path: 'separator.thickness', approved: '' }] })).toThrow(/empty approval/);
    expect(parseTokenApiApprovals({ version: 1, removals: [] })).toEqual({ version: 1, removals: [] });
  });

  it('rejects a snapshot that is not the committed shape', () => {
    expect(() => parseTokenApiSnapshot({ version: 2, tokens: [] })).toThrow(/version must be 1/);
    expect(() => parseTokenApiSnapshot({ version: 1, tokens: [{ path: 'separator.color', type: 'color' }, { path: 'separator.color', type: 'color' }] })).toThrow(
      /more than once/,
    );
  });

  it('derives an API snapshot from a multi-context token catalog while keeping api.json strict', () => {
    const catalog = {
      version: 1,
      tokens: [
        { path: 'color.accent.default', type: 'color', cssVar: '--todae-color-accent-default', cssValue: 'oklch(0.5 0.1 250)', context: 'light', layer: 'appearance' },
        { path: 'color.accent.default', type: 'color', cssVar: '--todae-color-accent-default', cssValue: 'oklch(0.7 0.1 250)', context: 'dark', layer: 'appearance' },
        { path: 'brand.ink', type: 'color', cssVar: '--todae-brand-ink', cssValue: 'oklch(0.2 0 0)', context: null, layer: 'contract' },
      ],
    };
    expect(parseTokenApiInput(catalog)).toEqual({
      version: 1,
      tokens: [
        { path: 'brand.ink', type: 'color' },
        { path: 'color.accent.default', type: 'color' },
      ],
    });
    expect(() =>
      parseTokenApiInput({
        version: 1,
        tokens: [
          { path: 'color.accent.default', type: 'color', cssVar: '--todae-color-accent-default', cssValue: 'oklch(0.5 0.1 250)', context: 'light', layer: 'appearance' },
          { path: 'color.accent.default', type: 'dimension', cssVar: '--todae-color-accent-default', cssValue: '1px', context: 'dark', layer: 'appearance' },
        ],
      }),
    ).toThrow(/color\.accent\.default/);
    expect(() =>
      parseTokenApiInput({
        version: 1,
        tokens: [
          { path: 'separator.color', type: 'color' },
          { path: 'separator.color', type: 'color' },
        ],
      }),
    ).toThrow(/more than once/);
  });

  it('uses custom file labels and approval hints when supplied', () => {
    const hint = 'Add the path to tokens/approvals.json or restore it.';
    expect(removalFailure([{ kind: 'removed', path: 'brand.ink' }], { hint })).toBe(
      `Public token API removed or renamed:\n- brand.ink\n${hint}`,
    );
    expect(() =>
      parseTokenApiApprovals(
        { version: 1, removals: [{ path: 'brand.ink', approved: '' }] },
        { label: 'tokens/approvals.json', hint },
      ),
    ).toThrow(/tokens\/approvals\.json has an empty approval for "brand\.ink"\. Add the path to tokens\/approvals\.json/);
  });
});

describe('check-token-api', () => {
  it('passes when a commit only adds a path', async () => {
    const root = await repo();
    const base = await commitSnapshot(root, [{ path: 'separator.color', type: 'color' }], 'base');
    const head = await commitSnapshot(
      root,
      [
        { path: 'separator.color', type: 'color' },
        { path: 'separator.inset', type: 'dimension' },
      ],
      'add separator.inset',
    );
    const result = check(root, base, head);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('no removals or renames');
  });

  it('fails a removal even when the commit includes a breaking changeset', async () => {
    const root = await repo();
    const base = await commitSnapshot(
      root,
      [
        { path: 'separator.color', type: 'color' },
        { path: 'separator.thickness', type: 'dimension' },
      ],
      'base',
    );
    await commitSnapshot(root, [{ path: 'separator.color', type: 'color' }], 'remove separator.thickness');
    await mkdir(join(root, '.changeset'), { recursive: true });
    await writeFile(
      join(root, '.changeset', 'remove-thickness.md'),
      '---\n"@tounsoo/todae": minor\n---\n\nRemove separator.thickness.\n\n- separator.thickness is gone.\n',
    );
    git(root, ['add', '.changeset/remove-thickness.md']);
    git(root, ['commit', '-m', 'mark the removal breaking']);
    const withChangeset = git(root, ['rev-parse', 'HEAD']).trim();
    const result = check(root, base, withChangeset);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('- separator.thickness');
    expect(result.stderr).toContain('api-approved-removals.json');
    expect(result.stderr).not.toContain('separator.color');
  });

  it('fails a type change even when the commit includes a breaking changeset', async () => {
    const root = await repo();
    const base = await commitSnapshot(root, [{ path: 'separator.thickness', type: 'dimension' }], 'base');
    await commitSnapshot(root, [{ path: 'separator.thickness', type: 'color' }], 'retype separator.thickness');
    await mkdir(join(root, '.changeset'), { recursive: true });
    await writeFile(
      join(root, '.changeset', 'retype-thickness.md'),
      '---\n"@tounsoo/todae": minor\n---\n\nRetype separator.thickness.\n\n- separator.thickness is a color.\n',
    );
    git(root, ['add', '.changeset/retype-thickness.md']);
    git(root, ['commit', '-m', 'mark the retype breaking']);
    const head = git(root, ['rev-parse', 'HEAD']).trim();
    const result = check(root, base, head);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('- separator.thickness (dimension → color)');
    expect(result.stderr).toContain('Otherwise restore the path.');
  });

  it('skips a removed path listed with a filled approval note', async () => {
    const root = await repo();
    const base = await commitSnapshot(
      root,
      [
        { path: 'separator.color', type: 'color' },
        { path: 'separator.thickness', type: 'dimension' },
      ],
      'base',
    );
    await commitSnapshot(root, [{ path: 'separator.color', type: 'color' }], 'remove separator.thickness');
    const file = join(root, approvalsPath);
    await writeFile(
      file,
      `${JSON.stringify({ version: 1, removals: [{ path: 'separator.thickness', approved: 'Ben, 2026-10-29, https://github.com/tounsoo/todae/pull/279' }] }, null, 2)}\n`,
    );
    git(root, ['add', approvalsPath]);
    git(root, ['commit', '-m', 'approve the removal']);
    const head = git(root, ['rev-parse', 'HEAD']).trim();
    const result = check(root, base, head);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('no removals or renames');
  });

  it('fails when an approval note is empty', async () => {
    const root = await repo();
    const base = await commitSnapshot(root, [{ path: 'separator.color', type: 'color' }], 'base');
    const file = join(root, approvalsPath);
    await writeFile(file, `${JSON.stringify({ version: 1, removals: [{ path: 'separator.thickness', approved: '  ' }] }, null, 2)}\n`);
    git(root, ['add', approvalsPath]);
    git(root, ['commit', '-m', 'empty approval']);
    const head = git(root, ['rev-parse', 'HEAD']).trim();
    const result = check(root, base, head);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('empty approval for "separator.thickness"');
  });

  it('ignores a main commit merged in that lacks a path added on the branch', async () => {
    const root = await repo();
    const base = await commitSnapshot(root, [{ path: 'separator.color', type: 'color' }], 'base');
    git(root, ['checkout', '-b', 'feature']);
    await commitSnapshot(
      root,
      [
        { path: 'separator.color', type: 'color' },
        { path: 'separator.thickness', type: 'dimension' },
      ],
      'add separator.thickness',
    );
    git(root, ['checkout', 'main']);
    await writeFile(join(root, 'note.txt'), 'main moved\n');
    git(root, ['add', 'note.txt']);
    git(root, ['commit', '-m', 'main moves']);
    git(root, ['checkout', 'feature']);
    git(root, ['merge', '--no-edit', '-m', 'merge main', 'main']);
    const head = git(root, ['rev-parse', 'HEAD']).trim();
    const result = check(root, base, head);
    expect(result.status).toBe(0);
  });

  it('checks branch commits made before main added the snapshot against their own fork point', async () => {
    const root = await repo();
    await writeFile(join(root, 'note.txt'), 'start\n');
    git(root, ['add', 'note.txt']);
    git(root, ['commit', '-m', 'start']);
    git(root, ['checkout', '-b', 'feature']);
    await writeFile(join(root, 'feature.txt'), 'feature\n');
    git(root, ['add', 'feature.txt']);
    git(root, ['commit', '-m', 'feature work']);
    git(root, ['checkout', 'main']);
    const base = await commitSnapshot(root, [{ path: 'separator.color', type: 'color' }], 'add the snapshot');
    git(root, ['checkout', 'feature']);
    git(root, ['merge', '--no-edit', '-m', 'merge main', 'main']);
    const head = await commitSnapshot(
      root,
      [
        { path: 'separator.color', type: 'color' },
        { path: 'separator.thickness', type: 'dimension' },
      ],
      'add separator.thickness',
    );
    expect(check(root, base, head).status).toBe(0);
    await commitSnapshot(root, [], 'remove separator.color');
    const removed = check(root, base, git(root, ['rev-parse', 'HEAD']).trim());
    expect(removed.status).toBe(1);
    expect(removed.stderr).toContain('separator.color');
  });

  it('fails when a later commit restores a path an earlier commit removed', async () => {
    const root = await repo();
    const base = await commitSnapshot(
      root,
      [
        { path: 'separator.color', type: 'color' },
        { path: 'separator.thickness', type: 'dimension' },
      ],
      'base',
    );
    await commitSnapshot(root, [{ path: 'separator.color', type: 'color' }], 'remove separator.thickness');
    const restored = await commitSnapshot(
      root,
      [
        { path: 'separator.color', type: 'color' },
        { path: 'separator.thickness', type: 'dimension' },
      ],
      'restore separator.thickness',
    );
    const result = check(root, base, restored);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('separator.thickness');
  });
});

describe('checkTokenApi', () => {
  it('checks a company tokens.catalog.json from a subdirectory and honors custom approvals', async () => {
    const root = await repo();
    const pkg = join(root, 'packages', 'brand');
    const catalogFile = join(pkg, 'src', 'theme', 'tokens.catalog.json');
    const approvalsFile = join(pkg, 'tokens', 'approved-removals.json');
    await mkdir(join(pkg, 'src', 'theme'), { recursive: true });
    await mkdir(join(pkg, 'tokens'), { recursive: true });
    const writeCatalog = async (rows: { path: string; type: string; context: string | null }[], message: string) => {
      await writeFile(
        catalogFile,
        `${JSON.stringify(
          {
            version: 1,
            tokens: rows.map((row) => ({
              path: row.path,
              type: row.type,
              cssVar: `--todae-${row.path.replaceAll('.', '-')}`,
              cssValue: 'oklch(0.5 0.1 200)',
              context: row.context,
              layer: 'appearance',
            })),
          },
          null,
          2,
        )}\n`,
      );
      git(root, ['add', '.']);
      git(root, ['commit', '-m', message]);
      return git(root, ['rev-parse', 'HEAD']).trim();
    };
    const base = await writeCatalog(
      [
        { path: 'brand.ink', type: 'color', context: 'light' },
        { path: 'brand.ink', type: 'color', context: 'dark' },
        { path: 'brand.accent', type: 'color', context: 'light' },
        { path: 'brand.accent', type: 'color', context: 'dark' },
      ],
      'base catalog',
    );
    const removed = await writeCatalog(
      [
        { path: 'brand.ink', type: 'color', context: 'light' },
        { path: 'brand.ink', type: 'color', context: 'dark' },
      ],
      'remove brand.accent',
    );
    const found = checkTokenApi({
      base,
      head: removed,
      snapshot: 'src/theme/tokens.catalog.json',
      cwd: pkg,
    });
    expect(found.breaks).toEqual([{ kind: 'removed', path: 'brand.accent' }]);

    await writeFile(
      approvalsFile,
      `${JSON.stringify({ version: 1, removals: [{ path: 'brand.accent', approved: 'Design review 2026-12-21' }] }, null, 2)}\n`,
    );
    git(root, ['add', '.']);
    git(root, ['commit', '-m', 'approve removal']);
    const approved = git(root, ['rev-parse', 'HEAD']).trim();
    expect(
      checkTokenApi({
        base,
        head: approved,
        snapshot: 'src/theme/tokens.catalog.json',
        approvals: 'tokens/approved-removals.json',
        cwd: pkg,
      }).breaks,
    ).toEqual([]);
  });
});
