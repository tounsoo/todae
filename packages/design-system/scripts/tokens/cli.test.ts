import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import * as tokensBuilder from '../tokens-builder.ts';

const binScript = join(import.meta.dirname, '../build-tokens.ts');
const tokensDir = join(import.meta.dirname, '../../tokens');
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

function git(cwd: string, args: string[]): string {
  return execFileSync('git', ['-c', 'commit.gpgsign=false', ...args], {
    cwd,
    env: { ...gitEnv, GIT_EDITOR: 'true', GIT_MERGE_AUTOEDIT: 'no' },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function runBin(cwd: string, args: string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings=ExperimentalWarning', binScript, ...args], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    if (typeof error !== 'object' || error === null) return { status: 1, stdout: '', stderr: String(error) };
    const status = 'status' in error && typeof error.status === 'number' ? error.status : 1;
    const stdout = 'stdout' in error && typeof error.stdout === 'string' ? error.stdout : '';
    const stderr = 'stderr' in error && typeof error.stderr === 'string' ? error.stderr : '';
    return { status, stdout, stderr };
  }
}

async function initCompanyRepo(): Promise<{ root: string; pkg: string }> {
  const root = await mkdtemp(join(tmpdir(), 'todae-tokens-cli-'));
  roots.push(root);
  git(root, ['init', '-b', 'main']);
  const pkg = join(root, 'packages', 'acme');
  await mkdir(join(pkg, 'tokens'), { recursive: true });
  await mkdir(join(pkg, 'src', 'theme'), { recursive: true });
  await mkdir(join(pkg, 'src', 'components'), { recursive: true });
  await mkdir(join(pkg, 'src', 'pages'), { recursive: true });
  return { root, pkg };
}

async function writeBrand(pkg: string, brandTokens: Record<string, unknown>): Promise<void> {
  await writeFile(
    join(pkg, 'tokens', 'resolver.json'),
    `${JSON.stringify(
      {
        $schema: 'https://www.designtokens.org/schemas/2025.10/resolver.json',
        name: 'acme',
        version: '2025.10',
        sets: {
          brand: {
            sources: [{ $ref: './brand.json' }],
            $extensions: { 'dev.todae': { layer: 'contract' } },
          },
        },
        resolutionOrder: [{ $ref: '#/sets/brand' }],
      },
      null,
      2,
    )}\n`,
  );
  await writeFile(join(pkg, 'tokens', 'brand.json'), `${JSON.stringify({ brand: brandTokens }, null, 2)}\n`);
}

describe('todae-tokens CLI subcommands', () => {
  it('supports optional --api output on build and audits history with api-check', async () => {
    const { root, pkg } = await initCompanyRepo();
    await writeBrand(pkg, {
      ink: { $type: 'color', $value: { $ref: '#/color/gray/900/$value' } },
      highlight: { $type: 'color', $value: { $ref: '#/color/accent/default/$value' } },
    });

    const buildArgs = [
      'build',
      '--resolver',
      'tokens/resolver.json',
      '--base',
      tokensDir,
      '--css',
      'src/theme/todae-theme.css',
      '--catalog',
      'src/theme/tokens.catalog.json',
      '--types',
      'src/theme/todae-theme.types.ts',
      '--api',
      'src/theme/tokens.api.json',
    ];
    const firstBuild = runBin(pkg, buildArgs);
    expect(firstBuild.status, firstBuild.stderr).toBe(0);
    expect(await readFile(join(pkg, 'src', 'theme', 'tokens.api.json'), 'utf8')).toContain('"brand.highlight"');
    expect(runBin(pkg, [...buildArgs, '--check']).status).toBe(0);

    git(root, ['add', '.']);
    git(root, ['commit', '-m', 'initial brand tokens']);
    const base = git(root, ['rev-parse', 'HEAD']).trim();

    await writeBrand(pkg, {
      ink: { $type: 'color', $value: { $ref: '#/color/gray/900/$value' } },
    });
    expect(runBin(pkg, buildArgs).status).toBe(0);
    git(root, ['add', '.']);
    git(root, ['commit', '-m', 'remove brand.highlight']);
    const removed = git(root, ['rev-parse', 'HEAD']).trim();

    const failedFromCatalog = runBin(pkg, [
      'api-check',
      '--snapshot',
      'src/theme/tokens.catalog.json',
      '--base',
      base,
      '--head',
      removed,
    ]);
    expect(failedFromCatalog.status).toBe(1);
    expect(failedFromCatalog.stderr).toContain('- brand.highlight');
    expect(failedFromCatalog.stderr).not.toContain('Ben');

    const failedFromApi = runBin(pkg, [
      'api-check',
      '--snapshot',
      'src/theme/tokens.api.json',
      '--base',
      base,
      '--head',
      removed,
    ]);
    expect(failedFromApi.status).toBe(1);
    expect(failedFromApi.stderr).toContain('- brand.highlight');

    await writeFile(
      join(pkg, 'tokens', 'approved-removals.json'),
      `${JSON.stringify({ version: 1, removals: [{ path: 'brand.highlight', approved: 'Acme DS review #12' }] }, null, 2)}\n`,
    );
    git(root, ['add', '.']);
    git(root, ['commit', '-m', 'approve removal']);
    const approved = git(root, ['rev-parse', 'HEAD']).trim();

    const passed = runBin(pkg, [
      'api-check',
      '--snapshot',
      'src/theme/tokens.api.json',
      '--approvals',
      'tokens/approved-removals.json',
      '--base',
      base,
      '--head',
      approved,
    ]);
    expect(passed.status, passed.stderr).toBe(0);
    expect(passed.stdout).toContain('no removals or renames');
  });

  it('reports token consumers, appends --summary, and enforces --fail-on-removed', async () => {
    const { root, pkg } = await initCompanyRepo();
    await writeBrand(pkg, {
      ink: { $type: 'color', $value: { $ref: '#/color/gray/900/$value' } },
      highlight: { $type: 'color', $value: { $ref: '#/color/accent/default/$value' } },
    });
    const buildArgs = [
      'build',
      '--resolver',
      'tokens/resolver.json',
      '--base',
      tokensDir,
      '--css',
      'src/theme/todae-theme.css',
      '--catalog',
      'src/theme/tokens.catalog.json',
      '--types',
      'src/theme/todae-theme.types.ts',
    ];
    expect(runBin(pkg, buildArgs).status).toBe(0);
    await writeFile(
      join(pkg, 'src', 'components', 'Banner.module.css'),
      '.banner { color: var(--todae-brand-ink); border-color: var(--todae-brand-highlight); }\n',
    );
    await writeFile(join(pkg, 'src', 'pages', 'home.css'), '.hero { color: var(--todae-brand-ink); }\n');
    git(root, ['add', '.']);
    git(root, ['commit', '-m', 'base acme']);
    const base = git(root, ['rev-parse', 'HEAD']).trim();

    await writeBrand(pkg, {
      ink: { $type: 'color', $value: { $ref: '#/color/gray/700/$value' } },
    });
    expect(runBin(pkg, buildArgs).status).toBe(0);
    git(root, ['add', '.']);
    git(root, ['commit', '-m', 'change ink and drop highlight']);
    const head = git(root, ['rev-parse', 'HEAD']).trim();

    const summary = join(root, 'summary.md');
    const report = runBin(pkg, [
      'consumers',
      '--catalog',
      'src/theme/tokens.catalog.json',
      '--source',
      'src/components',
      '--source',
      'src/pages',
      '--base',
      base,
      '--head',
      head,
      '--summary',
      summary,
    ]);
    expect(report.status, report.stderr).toBe(0);
    expect(report.stdout).toContain('| Banner | `--todae-brand-highlight`, `--todae-brand-ink` |');
    expect(report.stdout).toContain('Other files: `src/pages/home.css` (`--todae-brand-ink`).');
    expect(report.stdout).not.toContain('todae-theme.css');
    expect(report.stdout).toContain('⚠ Removed but still read');
    expect(await readFile(summary, 'utf8')).toContain('| Component | Reads | Via |');

    const strict = runBin(pkg, [
      'consumers',
      '--catalog',
      'src/theme/tokens.catalog.json',
      '--source',
      'src/components',
      '--base',
      base,
      '--head',
      head,
      '--fail-on-removed',
    ]);
    expect(strict.status).toBe(1);
    expect(strict.stderr).toContain('brand.highlight');

    const missingCatalog = runBin(pkg, [
      'consumers',
      '--catalog',
      'src/theme/does-not-exist.json',
      '--base',
      base,
      '--head',
      head,
    ]);
    expect(missingCatalog.status).toBe(1);
    expect(missingCatalog.stderr).toContain('src/theme/does-not-exist.json not found');
  });

  it('writes and checks optional --tailwind @theme inline output and skips it in consumers', async () => {
    const { root, pkg } = await initCompanyRepo();
    await writeBrand(pkg, {
      ink: { $type: 'color', $value: { $ref: '#/color/gray/900/$value' } },
    });
    const buildArgs = [
      'build',
      '--resolver',
      'tokens/resolver.json',
      '--base',
      tokensDir,
      '--css',
      'src/theme/todae-theme.css',
      '--catalog',
      'src/theme/tokens.catalog.json',
      '--types',
      'src/theme/todae-theme.types.ts',
      '--tailwind',
      'src/theme/todae-tailwind.css',
    ];
    const first = runBin(pkg, buildArgs);
    expect(first.status, first.stderr).toBe(0);
    const tailwind = await readFile(join(pkg, 'src', 'theme', 'todae-tailwind.css'), 'utf8');
    expect(tailwind).toContain('@theme inline {');
    expect(tailwind).toContain('--color-accent-default: var(--todae-color-accent-default);');
    expect(tailwind).toContain('--color-brand-ink: var(--todae-brand-ink);');
    expect(tailwind).toContain('--spacing-control-x: var(--todae-space-control-x);');
    expect(runBin(pkg, [...buildArgs, '--check']).status).toBe(0);

    git(root, ['add', '.']);
    git(root, ['commit', '-m', 'base with tailwind']);
    const base = git(root, ['rev-parse', 'HEAD']).trim();

    await writeBrand(pkg, {
      ink: { $type: 'color', $value: { $ref: '#/color/gray/700/$value' } },
    });
    expect(runBin(pkg, buildArgs).status).toBe(0);
    git(root, ['add', '.']);
    git(root, ['commit', '-m', 'update brand.ink']);
    const head = git(root, ['rev-parse', 'HEAD']).trim();

    const consumers = runBin(pkg, [
      'consumers',
      '--catalog',
      'src/theme/tokens.catalog.json',
      '--source',
      'src',
      '--base',
      base,
      '--head',
      head,
    ]);
    expect(consumers.status, consumers.stderr).toBe(0);
    expect(consumers.stdout).not.toContain('todae-tailwind.css');
  });

  it('fails when --snapshot is missing across the range and accepts symlinked absolute paths', async () => {
    const { root, pkg } = await initCompanyRepo();
    await writeBrand(pkg, {
      ink: { $type: 'color', $value: { $ref: '#/color/gray/900/$value' } },
    });
    const buildArgs = [
      'build',
      '--resolver',
      'tokens/resolver.json',
      '--base',
      tokensDir,
      '--css',
      'src/theme/todae-theme.css',
      '--catalog',
      'src/theme/tokens.catalog.json',
      '--types',
      'src/theme/todae-theme.types.ts',
    ];
    expect(runBin(pkg, buildArgs).status).toBe(0);
    git(root, ['add', '.']);
    git(root, ['commit', '-m', 'base']);
    const base = git(root, ['rev-parse', 'HEAD']).trim();

    const missing = runBin(pkg, ['api-check', '--snapshot', 'src/theme/typo.json', '--base', base, '--head', base]);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('src/theme/typo.json not found');

    const aliasDir = await mkdtemp(join(tmpdir(), 'todae-symlink-'));
    roots.push(aliasDir);
    const link = join(aliasDir, 'repo');
    await symlink(root, link);
    const viaSymlink = runBin(pkg, [
      'api-check',
      '--snapshot',
      join(link, 'packages', 'acme', 'src', 'theme', 'tokens.catalog.json'),
      '--base',
      base,
      '--head',
      base,
    ]);
    expect(viaSymlink.status, viaSymlink.stderr).toBe(0);
  });

  it('prints help for top-level and subcommands and keeps tokens-builder exports minimal', async () => {
    const top = runBin(process.cwd(), ['--help']);
    expect(top.status).toBe(0);
    expect(top.stdout).toContain('build');
    expect(top.stdout).toContain('api-check');
    expect(top.stdout).toContain('consumers');

    expect(runBin(process.cwd(), ['api-check', '--help']).stdout).toContain('Usage: todae-tokens api-check');
    expect(runBin(process.cwd(), ['consumers', '--help']).stdout).toContain('Usage: todae-tokens consumers');

    expect(typeof tokensBuilder.checkTokenApi).toBe('function');
    expect(typeof tokensBuilder.reportTokenConsumers).toBe('function');
    expect(typeof tokensBuilder.exportFigmaVariables).toBe('function');
    expect('parseTokenApiSnapshot' in tokensBuilder).toBe(false);
    expect('buildReport' in tokensBuilder).toBe(false);
  });

  it('writes and checks --figma Variables JSON with company tokens and aliases', async () => {
    const { pkg } = await initCompanyRepo();
    await writeBrand(pkg, {
      ink: { $type: 'color', $value: { $ref: '#/color/gray/900/$value' } },
      pad: { $type: 'dimension', $value: { value: 1.5, unit: 'rem' } },
    });

    const args = [
      'build',
      '--resolver',
      'tokens/resolver.json',
      '--base',
      tokensDir,
      '--css',
      'src/theme/todae-theme.css',
      '--catalog',
      'src/theme/tokens.catalog.json',
      '--types',
      'src/theme/todae-theme.types.ts',
      '--figma',
      'src/theme/figma-variables.json',
    ];
    const build = runBin(pkg, args);
    expect(build.status, build.stderr).toBe(0);
    expect(runBin(pkg, [...args, '--check']).status).toBe(0);

    const figma = JSON.parse(await readFile(join(pkg, 'src', 'theme', 'figma-variables.json'), 'utf8')) as {
      version: number;
      collections: Array<{ name: string }>;
      variables: Array<{ id: string; name: string; valuesByMode: Record<string, unknown> }>;
    };
    expect(figma.version).toBe(1);
    expect(figma.collections.map((c) => c.name)).toContain('appearance');
    const ink = figma.variables.find((v) => v.id === 'var:brand.ink');
    expect(ink?.name).toBe('brand/ink');
    expect(ink?.valuesByMode['mode:contract:default']).toEqual({ type: 'VARIABLE_ALIAS', id: 'var:color.gray.900' });
    const pad = figma.variables.find((v) => v.id === 'var:brand.pad');
    expect(pad?.valuesByMode['mode:contract:default']).toBe(24);
  });
});
