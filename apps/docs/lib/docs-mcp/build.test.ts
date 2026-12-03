import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS_ORIGIN } from '../origin';
import {
  MAX_CONCURRENT_BUILDS,
  MAX_ERROR_BYTES,
  baseContrast,
  buildTokenFiles,
  checkFiles,
  childProcess,
  runInProcess,
  resumeBuild,
  todaeTokensCli,
  todaeTokensDir,
} from './build';
import { MAX_RESPONSE_CHARS, deliver } from './budget';
import { GUIDES, GUIDE_TOPICS, getGuide } from './guides';
import { presentScaffold, scaffoldDesignSystem, type ScaffoldDraft } from './scaffold';
import { catalogTokens, getToken, listTokens } from './tokens';

const ACME = join(process.cwd(), '..', '..', 'packages', 'design-system', 'scripts', '__fixtures__', 'acme');

function readTree(root: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else out[relative(root, full).split('\\').join('/')] = JSON.parse(readFileSync(full, 'utf8'));
    }
  };
  walk(root);
  return out;
}

describe('token tools', () => {
  it('filters by path prefix and layer, and pages', () => {
    const accent = listTokens({ prefix: 'color.accent' });
    expect(accent.tokens.length).toBeGreaterThan(0);
    expect(accent.tokens.every((row) => row.path.startsWith('color.accent.'))).toBe(true);
    expect(listTokens({ prefix: 'color.accent.default' }).tokens.map((row) => row.context)).toEqual(['light', 'dark']);
    expect(listTokens({ prefix: 'color.acc' }).total).toBe(0);

    const density = listTokens({ layer: 'density' });
    expect(density.tokens.every((row) => row.layer === 'density')).toBe(true);
    const all = listTokens({ limit: 500 });
    expect(all.total).toBe(catalogTokens().length);
    expect(listTokens({ limit: 10, offset: 5 }).tokens).toEqual(catalogTokens().slice(5, 15));
    expect(listTokens({ limit: 10 }).hasMore).toBe(true);
    expect(listTokens({ limit: 500, offset: catalogTokens().length - 1 }).hasMore).toBe(false);
  });

  it('gives a token its value per context and the tokens that read it', () => {
    const accent = getToken('color.accent.default');
    expect(accent).toMatchObject({ type: 'color', layer: 'appearance', cssVar: '--todae-color-accent-default' });
    expect(accent.entry).toEqual({ kind: 'modifier', name: 'appearance' });
    expect(getToken('space.1').entry).toEqual({ kind: 'set', name: 'core' });
    expect(getToken('button.primary.bg.default').entry).toEqual({ kind: 'modifier', name: 'buttonVariant', context: 'primary' });
    expect(accent.values.map((row) => row.context)).toEqual(['light', 'dark']);
    expect(accent.description).toMatch(/brand accent/);
    // A component token without its own description takes its group's.
    expect(getToken('field.bg.default').description).toMatch(/^Field\.Root/);
    // A channel read (accent.soft) and a plain alias both count.
    expect(accent.referencedBy).toEqual(expect.arrayContaining(['color.accent.soft']));
    // A reader of space.10 is not a reader of space.1.
    const readers = getToken('space.1').referencedBy;
    expect(readers.length).toBeGreaterThan(0);
    for (const path of readers) {
      expect(getToken(path).values.some((row) => row.cssValue.includes('var(--todae-space-1)'))).toBe(true);
    }
    expect(() => getToken('color.nope')).toThrow('Unknown token "color.nope"');
  });

  it("measures Todae's contrast pairs in light and dark", async () => {
    const { pairs } = await baseContrast();
    expect(pairs.length).toBeGreaterThan(0);
    expect(pairs.every((pair) => pair.lc >= pair.min)).toBe(true);
    const onAccent = pairs.filter((pair) => pair.fg === 'color.on-accent' && pair.bg === 'color.accent.default');
    expect(onAccent.map((pair) => pair.where)).toEqual(['appearance "light"', 'appearance "dark"']);
    const selected = pairs.filter((pair) => pair.fg === 'nav.item.fg.current');
    expect(selected.map((pair) => pair.over)).toEqual([...Array(2)].flatMap(() => ['color.bg.canvas', 'color.bg.surface', 'color.bg.subtle', 'color.bg.elevated']));
    expect(onAccent.every((pair) => !('over' in pair))).toBe(true);
  });
});

describe('build_tokens', () => {
  it('builds the acme example and returns its CSS and types', async () => {
    const result = await buildTokenFiles(readTree(ACME));
    if (!result.ok) throw new Error(result.error);
    expect(result.css).toContain('@layer todae.theme');
    expect(result.css).toContain('--todae-brand-logo-size');
    expect(result.overrideTypes).toContain("'brand.logo.size': 'dimension'");
  });

  it('passes scope on as --scope', async () => {
    const result = await buildTokenFiles(readTree(ACME), { scope: '.acme' });
    if (!result.ok) throw new Error(result.error);
    expect(result.css).toContain('@scope (.acme) {');
    const refused = await buildTokenFiles(readTree(ACME), { scope: '.acme { color: red' });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toMatch(/^--scope/);
  });

  it('returns the build error, without the temporary folder', async () => {
    const files = readTree(ACME);
    files['appearance/light.json'] = {
      color: { accent: { default: { $type: 'color', $value: { colorSpace: 'oklch', components: [0.97, 0.02, 90] } } } },
      brand: { ink: { $type: 'color', $value: { $ref: '#/color/gray/900/$value' } } },
    };
    const result = await buildTokenFiles(files);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain('contrast');
    expect(result.error).not.toContain(tmpdir());

    const missing = await buildTokenFiles({ 'resolver.json': files['resolver.json'], 'brand.json': files['brand.json'] });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error).toMatch(/^Failed to read appearance\/light\.json/);

    // The resolver's own errors name it by a path relative to the working directory.
    const empty = await buildTokenFiles({ 'resolver.json': {} });
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error).toMatch(/^resolver\.json must be/);
  });

  it('refuses paths that leave the folder or are not JSON', () => {
    const resolver = { 'resolver.json': {} };
    for (const bad of ['../x.json', 'a/../../x.json', '/etc/x.json', './x.json', 'x.txt', 'a\\b.json', 'x.json/']) {
      expect(() => checkFiles({ ...resolver, [bad]: {} }), bad).toThrow('Invalid file path');
    }
    expect(() => checkFiles({ 'appearance/light.json': {} })).toThrow('resolver.json');
    expect(() => checkFiles({ ...resolver, 'resolver.json/x.json': {} })).toThrow('both a file and the folder');
    expect(() => checkFiles({ ...resolver, 'big.json': 'x'.repeat(600 * 1024) })).toThrow('at most');
    expect(checkFiles({ ...resolver, 'appearance/light.json': '{}' }).get('appearance/light.json')).toBe('{}');
    expect(checkFiles({ ...resolver, 'a.json': { a: { b: 1 } } }).get('a.json')).toBe('{"a":{"b":1}}');
    expect(() => checkFiles({ 'tokens/resolver.json': {} }, 'tokens/resolver.json')).not.toThrow();
  });

  // Each color-scheme modifier doubles the contexts every appearance contrast pair is measured in.
  function schemes(count: number) {
    const ink = (i: number, l: number) => ({
      brand: { [`s${i}`]: { ink: { $type: 'color', $value: { colorSpace: 'oklch', components: [l, 0, 0] } } } },
    });
    const names = Array.from({ length: count }, (_, i) => i);
    return {
      version: '2025.10',
      modifiers: Object.fromEntries(
        names.map((i) => [
          `s${i}`,
          {
            default: 'light',
            contexts: { light: [ink(i, 0.2)], dark: [ink(i, 0.9)] },
            $extensions: { 'dev.todae': { layer: 'appearance', attribute: `data-s${i}`, colorScheme: true } },
          },
        ]),
      ),
      resolutionOrder: names.map((i) => ({ $ref: `#/modifiers/s${i}` })),
    };
  }

  it('stops a build that runs too long', async () => {
    expect((await buildTokenFiles({ 'resolver.json': schemes(1) })).ok).toBe(true);
    const started = performance.now();
    const result = await buildTokenFiles({ 'resolver.json': schemes(18) }, { timeout: 500 });
    expect(performance.now() - started).toBeLessThan(3000);
    expect(result).toEqual({ ok: false, error: expect.stringContaining('was stopped'), source: 'todae-docs' });
  });

  it('refuses a build past the concurrent limit', async () => {
    const slow = Array.from({ length: MAX_CONCURRENT_BUILDS }, () =>
      buildTokenFiles({ 'resolver.json': schemes(18) }, { timeout: 1500 }),
    );
    const refused = await buildTokenFiles(readTree(ACME));
    expect(refused).toEqual({ ok: false, error: expect.stringContaining('other builds'), source: 'todae-docs' });
    await Promise.all(slow);
    // The slots free up once those builds end.
    expect((await buildTokenFiles(readTree(ACME))).ok).toBe(true);
  });

  it('reports a build that prints too many errors, or fails without saying why', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'todae-fake-cli-'));
    try {
      const noisy = join(dir, 'noisy.js');
      writeFileSync(noisy, `process.stderr.write('contrast: pair failed\\n'.repeat(${MAX_ERROR_BYTES})); process.exitCode = 1;`);
      const loud = await buildTokenFiles(readTree(ACME), { run: childProcess(noisy) });
      expect(loud.ok).toBe(false);
      if (!loud.ok) {
        expect(loud.error).toMatch(/^contrast: pair failed\n/);
        expect(loud.error).toMatch(/more errors than fit, and the rest were cut$/);
        expect(loud.error).not.toContain('was stopped');
      }
      const quiet = join(dir, 'quiet.js');
      writeFileSync(quiet, 'process.exitCode = 3;');
      expect(await buildTokenFiles(readTree(ACME), { run: childProcess(quiet) })).toEqual({
        ok: false,
        error: 'The build failed with exit code 3',
        source: 'todae-docs',
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('builds in process with the same results as the CLI', async () => {
    const contrastFailure = readTree(ACME);
    contrastFailure['appearance/light.json'] = {
      color: { accent: { default: { $type: 'color', $value: { colorSpace: 'oklch', components: [0.97, 0.02, 90] } } } },
      brand: { ink: { $type: 'color', $value: { $ref: '#/color/gray/900/$value' } } },
    };
    const nested = Object.fromEntries(Object.entries(readTree(ACME)).map(([path, value]) => [`tokens/${path}`, value]));
    const calls: [Record<string, unknown>, { resolver?: string; scope?: string }][] = [
      [readTree(ACME), {}],
      [readTree(ACME), { scope: '.acme' }],
      [readTree(ACME), { scope: '.acme { color: red' }],
      [contrastFailure, {}],
      [{ 'resolver.json': contrastFailure['resolver.json'], 'brand.json': contrastFailure['brand.json'] }, {}],
      [{ 'resolver.json': {} }, {}],
      [{ 'resolver.json': '{' }, {}],
      [nested, { resolver: 'tokens/resolver.json' }],
    ];
    for (const [files, options] of calls) {
      const inProcess = await buildTokenFiles(files, { ...options, run: runInProcess });
      expect(inProcess).toEqual(await buildTokenFiles(files, options));
      if (!inProcess.ok) expect(inProcess.error).not.toContain(tmpdir());
    }
  });

  it('builds a resolver that is not at the top level', async () => {
    const files = Object.fromEntries(Object.entries(readTree(ACME)).map(([path, value]) => [`tokens/${path}`, value]));
    expect((await buildTokenFiles(files, { resolver: 'tokens/resolver.json' })).ok).toBe(true);
  });

  it("finds Todae's tokens folder", () => {
    expect(readdirSync(todaeTokensDir())).toContain('resolver.json');
    expect(() => todaeTokensDir(join(tmpdir(), 'no-such-docs-app'))).toThrow('Could not find');
    expect(todaeTokensCli()).toMatch(/dist\/scripts\/build-tokens\.js$/);
    expect(() => todaeTokensCli(join(tmpdir(), 'no-such-docs-app'))).toThrow('Could not find');
  });
});

describe('scaffold_design_system', () => {
  it('drafts files that build, with declarations for new names', async () => {
    const result = await scaffoldDesignSystem({
      name: 'acme',
      colors: {
        light: { 'color.accent.default': [0.45, 0.16, 25] },
        dark: { 'color.accent.default': [0.78, 0.13, 25] },
      },
      buttonVariants: ['outline', 'soft-tint'],
      densities: ['roomy'],
    });
    expect(result.build).toEqual({ ok: true });
    expect(result.tokensFolder).toBe('tokens');
    expect(Object.keys(result.tokenFiles)).toEqual([
      'resolver.json',
      'appearance/light.json',
      'appearance/dark.json',
      'density/roomy.json',
      'button.outline.json',
      'button.soft-tint.json',
    ]);
    expect(result.otherFiles.map((file) => file.path)).toEqual(['src/todae.d.ts']);
    // A new density is Todae's comfortable file as it is written.
    expect(result.tokenFiles['density/roomy.json']).toBe(readFileSync(join(todaeTokensDir(), 'density', 'comfortable.json'), 'utf8'));
    const dts = result.otherFiles[0]?.contents ?? '';
    expect(dts).toContain('export {};');
    expect(dts).toContain('    outline: true;');
    expect(dts).toContain("    'soft-tint': true;");
    expect(dts).toContain('    roomy: true;');

    // tokenFiles go to build_tokens as they are.
    expect((await buildTokenFiles(result.tokenFiles)).ok).toBe(true);
  });

  it('sets core and contract values the way Fernway does, and they build', async () => {
    const result = await scaffoldDesignSystem({
      name: 'cabin',
      buttonVariants: ['soft'],
      core: {
        'radius.md': { value: 0.625, unit: 'rem' },
        'font.family.sans': ['Avenir Next', 'Avenir', 'system-ui', 'sans-serif'],
        'font.weight.bold': 750,
        'motion.duration.fast': { value: 120, unit: 'ms' },
        'motion.easing.enter': [0.2, 0, 0, 1],
      },
      contract: {
        'button.base.radius': { $ref: '#/radius/full/$value' },
        'card.shadow': { $ref: '#/shadow/none/$value' },
        'motion.popup.duration.enter': { value: 180, unit: 'ms' },
        'button.primary.border.default': { $ref: '#/color/accent/default/$value' },
        'button.soft.bg.default': { colorSpace: 'oklch', components: [0.93, 0.04, 150] },
      },
    });
    expect(result.build).toEqual({ ok: true });
    // A role duration is a motion preset token, so it goes in the default preset, standard.
    expect(Object.keys(result.tokenFiles)).toEqual(['resolver.json', 'core.json', 'motion/standard.json', 'button.json', 'button.soft.json', 'button.primary.json', 'contract.json']);
    const resolver = JSON.parse(result.tokenFiles['resolver.json'] ?? '{}') as Record<string, unknown>;
    expect(resolver.resolutionOrder).toEqual([
      { $ref: '#/sets/core' },
      { $ref: '#/modifiers/motion' },
      { $ref: '#/sets/button' },
      { $ref: '#/modifiers/buttonVariant' },
      { $ref: '#/sets/contract' },
    ]);
    expect(resolver.sets).toEqual({
      core: { sources: [{ $ref: './core.json' }], $extensions: { 'dev.todae': { layer: 'core' } } },
      button: { sources: [{ $ref: './button.json' }], $extensions: { 'dev.todae': { layer: 'contract' } } },
      contract: { sources: [{ $ref: './contract.json' }], $extensions: { 'dev.todae': { layer: 'contract' } } },
    });
    const core = JSON.parse(result.tokenFiles['core.json'] ?? '{}') as { motion: { duration: { fast: unknown } } };
    expect(core.motion.duration.fast).toEqual({ $type: 'duration', $value: { value: 120, unit: 'ms' } });
    // The new variant's copy of secondary keeps its other tokens and takes the one set here.
    const soft = JSON.parse(result.tokenFiles['button.soft.json'] ?? '{}') as { button: { soft: { bg: Record<string, unknown>; fg: unknown } } };
    expect(soft.button.soft.bg.default).toEqual({ $type: 'color', $value: { colorSpace: 'oklch', components: [0.93, 0.04, 150] } });
    expect(soft.button.soft.fg).toBeDefined();
    const built = await buildTokenFiles(result.tokenFiles);
    expect(built.ok && built.css).toContain('--todae-motion-duration-fast: 120ms');
  });

  it('rejects a core or contract path from another layer, and reports a value of the wrong type', async () => {
    await expect(scaffoldDesignSystem({ name: 'a', core: { 'card.shadow': 1 } })).rejects.toThrow('not a core token');
    await expect(scaffoldDesignSystem({ name: 'a', contract: { 'radius.md': 1 } })).rejects.toThrow('not a contract token');
    await expect(scaffoldDesignSystem({ name: 'a', contract: { 'button.outline.bg.default': 1 } })).rejects.toThrow('not a contract token');
    const wrong = await scaffoldDesignSystem({ name: 'a', core: { 'motion.duration.fast': 'fast' } });
    expect(wrong.build.ok).toBe(false);
  });

  it('reports a failing build instead of throwing', async () => {
    const result = await scaffoldDesignSystem({
      name: 'pale',
      colors: {
        light: { 'color.accent.default': [0.97, 0.02, 90] },
        dark: { 'color.accent.default': [0.78, 0.13, 25] },
      },
    });
    expect(result.build.ok).toBe(false);
    if (!result.build.ok) expect(result.build.error).toContain('color.on-accent');
  });

  it('builds an empty starter', async () => {
    const result = await scaffoldDesignSystem({ name: 'blank' });
    expect(result.build.ok).toBe(true);
    expect(Object.keys(result.tokenFiles)).toEqual(['resolver.json']);
    expect(result.otherFiles).toEqual([]);
  });

  it('rejects names Todae has, repeats, and tokens that are not appearance colors', async () => {
    await expect(scaffoldDesignSystem({ name: 'Acme' })).rejects.toThrow('Invalid name');
    await expect(scaffoldDesignSystem({ name: 'a', buttonVariants: ['ghost'] })).rejects.toThrow('already has');
    await expect(scaffoldDesignSystem({ name: 'a', densities: ['compact'] })).rejects.toThrow('already has');
    await expect(scaffoldDesignSystem({ name: 'a', buttonVariants: ['base'] })).rejects.toThrow('reserved');
    expect((await scaffoldDesignSystem({ name: 'base', densities: ['base'] })).build.ok).toBe(true);
    await expect(scaffoldDesignSystem({ name: 'a', densities: ['roomy', 'roomy'] })).rejects.toThrow('twice');
    await expect(
      scaffoldDesignSystem({ name: 'a', colors: { light: { 'space.1': [0.5, 0.1, 10] }, dark: { 'space.1': [0.5, 0.1, 10] } } }),
    ).rejects.toThrow('not an appearance color token');
    await expect(
      scaffoldDesignSystem({ name: 'a', colors: { light: { 'color.accent.default': [0.5, 0.1, 10] }, dark: {} } }),
    ).rejects.toThrow('same tokens');
    // Keys that would join to the same string still differ.
    await expect(
      scaffoldDesignSystem({
        name: 'a',
        colors: {
          light: { 'color.accent.default,color.accent.hover': [0.5, 0.1, 10] },
          dark: { 'color.accent.default': [0.5, 0.1, 10], 'color.accent.hover': [0.5, 0.1, 10] },
        },
      }),
    ).rejects.toThrow('same tokens');
  });

  it('shrinks a file of quotes until each page fits and the file rebuilds', () => {
    const contents = '"'.repeat(50_000);
    const draft: ScaffoldDraft = {
      tokensFolder: 'tokens',
      tokenFiles: { 'quoted.json': contents },
      otherFiles: [],
      build: { ok: true },
      command: 'npx --no todae-tokens build --resolver ./tokens/resolver.json',
      docsUrl: `${DOCS_ORIGIN}/guides/build-on-todae`,
      source: 'todae-docs',
    };
    let offset = 0;
    let char = 0;
    let rebuilt = '';
    let pages = 0;
    for (let step = 0; step < 40; step += 1) {
      const page = presentScaffold(draft, offset, char, { name: 'acme' });
      expect(JSON.stringify(page).length).toBeLessThanOrEqual(MAX_RESPONSE_CHARS);
      const record = page as ScaffoldDraft & { file?: { group?: string; contents?: string }; cursor?: { offset?: number; char?: number } };
      if (record.file?.group === 'tokenFiles' && typeof record.file.contents === 'string') rebuilt += record.file.contents;
      pages += 1;
      const cursor = record.cursor;
      if (!cursor) break;
      const next = cursor.offset ?? offset;
      const nextChar = cursor.char ?? 0;
      expect(next > offset || nextChar > char).toBe(true);
      offset = next;
      char = nextChar;
    }
    expect(pages).toBeGreaterThan(1);
    expect(rebuilt).toBe(contents);
  });
});

describe('get_guide', () => {
  it('returns each guide page with absolute links', () => {
    for (const topic of GUIDE_TOPICS) {
      const guide = getGuide(topic);
      expect(guide.docsUrl).toBe(`${DOCS_ORIGIN}/${GUIDES[topic]}`);
      const text = guide.kind === 'outline' ? guide.intro : guide.markdown;
      expect(text).toMatch(/^# /m);
      expect(text).not.toMatch(/\]\(\/[a-z]/);
      if (guide.kind === 'outline') {
        const section = getGuide(topic, { section: guide.sections[0]?.anchor });
        if (section.kind !== 'section') throw new Error('expected a section');
        expect(section.markdown).not.toMatch(/\]\(\/[a-z]/);
      }
    }
  });

  it('returns the A2UI mapping and the example in one call', () => {
    const guide = getGuide('a2ui');
    expect(guide.kind).toBe('page');
    if (guide.kind !== 'page') throw new Error('expected the whole page');
    const names = ['Text', 'Image', 'Icon', 'Video', 'AudioPlayer', 'Row', 'Column', 'List', 'Card', 'Tabs', 'Modal', 'Divider', 'Button', 'TextField', 'CheckBox', 'ChoicePicker', 'Slider', 'DateTimeInput'];
    for (const name of names) expect(guide.markdown).toContain(`<td>${name}</td>`);
    expect(guide.markdown).toContain('createComponentImplementation');
    expect(guide.markdown).toContain('basicCatalog.copyWith');
    expect(guide.markdown).toContain('new MessageProcessor');
    expect(guide.markdown).toContain('getRendererCapabilities');
    expect(guide.markdown).toContain('supportedCatalogIds');
    expect(guide.markdown).toContain('a2uiRendererCapabilities');
    expect(guide.markdown).toContain('params.capabilities.a2ui');
    expect(guide.markdown).toContain('params._meta.a2ui');
    const text = deliver(guide);
    expect(text.length).toBeLessThanOrEqual(MAX_RESPONSE_CHARS);
    const body = JSON.parse(text) as { kind: string; markdown?: string };
    expect(body.kind).toBe('page');
    expect(body.markdown).toContain('createComponentImplementation');
    expect(body.markdown).toContain('<td>ChoicePicker</td>');
  });
});

describe('build response budget', () => {
  it('returns the rest of a large build from the cursor, with nothing dropped', () => {
    const css = `${'a'.repeat(25_000)}\n${'b'.repeat(25_000)}\n`;
    const overrideTypes = `${'export type Theme = { n: number };\n'.repeat(400)}`;
    const full = { ok: true as const, css, overrideTypes, source: 'todae-docs' as const };
    let cursor: { field?: 'css' | 'overrideTypes'; offset?: number } | undefined;
    let cssOut = '';
    let typesOut = '';
    for (let step = 0; step < 8; step += 1) {
      const text = deliver(resumeBuild(full, cursor));
      expect(text.length).toBeLessThanOrEqual(MAX_RESPONSE_CHARS);
      const body = JSON.parse(text) as { css?: string; overrideTypes?: string; cursor?: { field: 'css' | 'overrideTypes'; offset: number }; kind?: string };
      expect(body.kind).not.toBe('over-budget');
      cssOut += body.css ?? '';
      typesOut += body.overrideTypes ?? '';
      if (!body.cursor) {
        cursor = undefined;
        break;
      }
      cursor = body.cursor;
    }
    expect(cursor).toBeUndefined();
    expect(cssOut).toBe(css);
    expect(typesOut).toBe(overrideTypes);
  });
});
