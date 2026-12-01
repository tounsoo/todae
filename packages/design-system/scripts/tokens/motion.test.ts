import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { tokenApiSnapshot } from './api.ts';
import { buildCompanyTokens, buildTokensGraph } from './build.ts';
import { flattenTokens } from './resolver.ts';
import { themeOverrideStyle } from '../../src/providers/themeOverride.ts';
import { serializeValue } from './serialize.ts';

const TODAE = join(import.meta.dirname, '../../tokens');

const spring = (points: number[], fallback: unknown = [0.3, 1.3, 0.6, 1]) => ({
  $type: 'linearEasing',
  $value: { points },
  $extensions: { 'dev.todae': { fallback } },
});

describe('linearEasing', () => {
  const css = (node: Record<string, unknown>) => serializeValue(flattenTokens({ x: { y: node } } as never).get('x.y')!, 'x.y');

  it('writes CSS linear() from its points, and its required cubicBezier fallback', () => {
    const out = css(spring([0, 0.6, 1.08, 0.98, 1]));
    expect(out.cssValue).toBe('linear(0, 0.6, 1.08, 0.98, 1)');
    expect(out.fallbackCss).toBe('cubic-bezier(0.3, 1.3, 0.6, 1)');
  });

  it('starts at 0 and ends at 1', () => {
    expect(() => css(spring([0.1, 1]))).toThrow(/linearEasing points must start at 0 and end at 1/);
    expect(() => css(spring([0, 0.9]))).toThrow(/linearEasing points must start at 0 and end at 1/);
  });

  it('takes at least two finite points', () => {
    expect(() => css(spring([0]))).toThrow(/at least two/);
    expect(() => css(spring([0, Number.NaN, 1]))).toThrow(/finite numbers/);
    expect(() => css({ ...spring([0, 1]), $value: [0, 1] })).toThrow(/\{ points: number\[\] \}/);
  });

  it('requires a cubicBezier fallback in $extensions["dev.todae"]', () => {
    const { $extensions: _, ...bare } = spring([0, 1]);
    expect(() => css(bare)).toThrow(/needs \$extensions\["dev\.todae"\]\.fallback/);
    expect(() => css(spring([0, 1], [1.2, 0, 0, 1]))).toThrow(/fallback.*x values must be in \[0, 1\]/);
  });

  it('records a path whose contexts mix cubicBezier and linearEasing as cubicBezier in the API', () => {
    const api = tokenApiSnapshot([
      { path: 'popover.motion.easing.enter', type: 'cubicBezier' },
      { path: 'popover.motion.easing.enter', type: 'linearEasing' },
    ]);
    expect(api.tokens).toEqual([{ path: 'popover.motion.easing.enter', type: 'cubicBezier' }]);
    expect(() =>
      tokenApiSnapshot([
        { path: 'x.y', type: 'number' },
        { path: 'x.y', type: 'linearEasing' },
      ]),
    ).toThrow(/has types/);
  });
});

describe('a resolver with a spring', () => {
  const temps: string[] = [];
  afterEach(async () => {
    await Promise.all(temps.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  async function build(contexts: Record<string, Record<string, unknown>>) {
    const root = await mkdtemp(join(tmpdir(), 'todae-spring-'));
    temps.push(root);
    const core = {
      motion: {
        easing: {
          enter: { $type: 'cubicBezier', $value: [0.2, 0.8, 0.2, 1] },
          exit: { $type: 'cubicBezier', $value: [0.4, 0, 1, 1] },
        },
      },
    };
    await writeFile(join(root, 'core.json'), JSON.stringify(core));
    for (const [name, tree] of Object.entries(contexts)) await writeFile(join(root, `${name}.json`), JSON.stringify(tree));
    const resolver = {
      version: '2025.10',
      sets: { core: { sources: [{ $ref: './core.json' }], $extensions: { 'dev.todae': { layer: 'core' } } } },
      modifiers: {
        motion: {
          default: Object.keys(contexts)[0],
          contexts: Object.fromEntries(Object.keys(contexts).map((name) => [name, [{ $ref: `./${name}.json` }]])),
          $extensions: { 'dev.todae': { layer: 'motion', rules: ['motion-preset'], attribute: 'data-motion', inputs: true } },
        },
      },
      resolutionOrder: [{ $ref: '#/sets/core' }, { $ref: '#/modifiers/motion' }],
    };
    await writeFile(join(root, 'resolver.json'), JSON.stringify(resolver));
    return buildTokensGraph(root);
  }

  const plain = { dialog: { motion: { easing: { enter: { $type: 'cubicBezier', $description: 'Dialog enter curve.', $value: { $ref: '#/motion/easing/enter/$value' } } } } } };
  const bouncy = { dialog: { motion: { easing: { enter: spring([0, 0.7, 1.1, 1]) } } } };

  it('lets one context give a cubicBezier path a spring', async () => {
    const graph = await build({ standard: plain, expressive: bouncy });
    expect(graph.css).toContain('[data-motion="expressive"] {\n  --_todae-dialog-motion-easing-enter: linear(0, 0.7, 1.1, 1);');
    expect(JSON.parse(graph.api).tokens).toEqual(expect.arrayContaining([{ path: 'dialog.motion.easing.enter', type: 'cubicBezier' }]));
    expect(graph.overrideKeys).toContain(`'dialog.motion.easing.enter': 'cubicBezier'`);
  });

  it('writes the fallback where linear() is missing, after the spring, on the same selector', async () => {
    const { css } = await build({ standard: plain, expressive: bouncy });
    const block = '@supports not (transition-timing-function: linear(0, 1)) {\n  [data-motion="expressive"] {\n    --_todae-dialog-motion-easing-enter: cubic-bezier(0.3, 1.3, 0.6, 1);\n  }\n}';
    expect(css).toContain(block);
    expect(css.indexOf(block)).toBeGreaterThan(css.indexOf('[data-motion="expressive"] {\n  --_todae-dialog-motion-easing-enter: linear('));
  });

  it('falls back to the plain enter curve under reduced motion, after the @supports rule, so nothing overshoots', async () => {
    const { css } = await build({ standard: plain, expressive: bouncy });
    const block = '@media (prefers-reduced-motion: reduce) {\n  [data-motion="expressive"] {\n    --_todae-dialog-motion-easing-enter: var(--todae-motion-easing-enter);\n  }\n}';
    expect(css).toContain(block);
    expect(css.indexOf(block)).toBeGreaterThan(css.indexOf('@supports not (transition-timing-function: linear(0, 1))'));
  });

  it('writes no fallback rules for a context with no spring', async () => {
    const { css } = await build({ standard: plain, calm: plain });
    expect(css).not.toContain('@supports');
    // The only reduced-motion rule left is the switch for springs set outside the stylesheet.
    expect(css.split('prefers-reduced-motion')).toHaveLength(2);
  });

  it('rejects a spring on the core enter curve, which reduced motion falls back to', async () => {
    const root = await mkdtemp(join(tmpdir(), 'todae-spring-core-'));
    temps.push(root);
    await writeFile(join(root, 'core.json'), JSON.stringify({ motion: { easing: { enter: spring([0, 1.1, 1]) } } }));
    await writeFile(
      join(root, 'resolver.json'),
      JSON.stringify({
        version: '2025.10',
        sets: { core: { sources: [{ $ref: './core.json' }], $extensions: { 'dev.todae': { layer: 'core' } } } },
        modifiers: {},
        resolutionOrder: [{ $ref: '#/sets/core' }],
      }),
    );
    await expect(buildTokensGraph(root)).rejects.toThrow(/"motion\.easing\.enter" can't be a linearEasing/);
  });

  it('holds a motion preset to role durations, appear-and-go curves, the popover scale and the dialog offset', async () => {
    const stray = { ...plain, button: { motion: { scale: { $type: 'number', $value: 0.98 } } } };
    await expect(build({ standard: stray })).rejects.toThrow(
      /motion preset token "button\.motion\.scale" must be motion\.<role>\.duration\.enter\|exit, <component>\.motion\.easing\.enter\|exit, popover\.motion\.scale or dialog\.motion\.offset/,
    );
    const core = { ...plain, motion: { duration: { fast: { $type: 'duration', $value: { value: 100, unit: 'ms' } } } } };
    await expect(build({ standard: core })).rejects.toThrow(/motion preset token "motion\.duration\.fast" must be/);
  });

  it('keeps hover fades and the toast offset out of a preset, since they stay in the contract', async () => {
    const duration = { $type: 'duration', $value: { value: 100, unit: 'ms' } };
    const strays: [string, Record<string, unknown>][] = [
      ['control.motion.duration', { control: { motion: { duration } } }],
      ['control.motion.extended.duration', { control: { motion: { extended: { duration } } } }],
      ['control.motion.easing', { control: { motion: { easing: { $type: 'cubicBezier', $value: [0.2, 0.8, 0.2, 1] } } } }],
      ['toast.motion.offset', { toast: { motion: { offset: { $type: 'dimension', $value: { value: 0.5, unit: 'rem' } } } } }],
    ];
    for (const [path, tree] of strays) {
      await expect(build({ standard: { ...plain, ...tree } }), path).rejects.toThrow(`motion preset token "${path}" must be`);
    }
  });

  it('sets the reduced-motion switch a spring outside the stylesheet reads, wherever the contract is re-declared', async () => {
    const { css } = await build({ standard: plain, expressive: bouncy });
    const block = '@media (prefers-reduced-motion: reduce) {\n  :root,\n  [data-motion] {\n    --_todae--spring-reduced: var(--todae-motion-easing-enter);\n  }\n}';
    expect(css).toContain(block);
    // Nothing sets it outside that media query, so a spring that reads it first runs as given.
    expect(css.split('--_todae--spring-reduced')).toHaveLength(2);
  });

  it('sets the very property a ThemeProvider spring override reads, so the two names cannot drift', async () => {
    const { css } = await build({ standard: plain, expressive: bouncy });
    const written = themeOverrideStyle({ 'dialog.motion.easing.enter': { points: [0, 0.7, 1.1, 1] } })['--todae-dialog-motion-easing-enter']!;
    const read = written.match(/^var\((--[a-z_-]+), linear\(0, 0\.7, 1\.1, 1\)\)$/)?.[1];
    expect(read).toBeDefined();
    expect(css).toContain(`    ${read}: var(--todae-motion-easing-enter);`);
  });
});

describe('a company package with a spring in one preset', () => {
  const temps: string[] = [];
  afterEach(async () => {
    await Promise.all(temps.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it('types the curve as cubicBezier for ThemeProvider, whichever context is a spring', async () => {
    const root = await mkdtemp(join(tmpdir(), 'todae-spring-company-'));
    temps.push(root);
    const curve = (enter: unknown) => ({ dialog: { motion: { easing: { enter } } } });
    await writeFile(join(root, 'expressive.json'), JSON.stringify(curve(spring([0, 0.7, 1.1, 1]))));
    await writeFile(join(root, 'calm.json'), JSON.stringify(curve({ $type: 'cubicBezier', $value: [0.3, 0.7, 0.2, 1] })));
    await writeFile(
      join(root, 'resolver.json'),
      JSON.stringify({
        version: '2025.10',
        sets: {},
        modifiers: {
          motion: {
            // The spring comes last, so a last-one-wins map would type the curve linearEasing.
            contexts: { calm: [{ $ref: './calm.json' }], expressive: [{ $ref: './expressive.json' }] },
            $extensions: { 'dev.todae': { layer: 'motion', attribute: 'data-motion', inputs: true } },
          },
        },
        resolutionOrder: [{ $ref: '#/modifiers/motion' }],
      }),
    );
    const { overrideTypes } = await buildCompanyTokens({ resolver: join(root, 'resolver.json'), base: TODAE });
    expect(overrideTypes).toContain(`'dialog.motion.easing.enter': 'cubicBezier'`);
    expect(overrideTypes).not.toContain('linearEasing');
  });

  it('names the motion modifier for a role, curve, scale or offset left in the contract set', async () => {
    const strays: [string, Record<string, unknown>][] = [
      ['motion.reveal.duration.enter', { motion: { reveal: { duration: { enter: { $type: 'duration', $value: { value: 300, unit: 'ms' } } } } } }],
      ['dialog.motion.easing.enter', { dialog: { motion: { easing: { enter: { $type: 'cubicBezier', $value: [0.3, 0.7, 0.2, 1] } } } } }],
      ['popover.motion.scale', { popover: { motion: { scale: { $type: 'number', $value: 0.9 } } } }],
      ['dialog.motion.offset', { dialog: { motion: { offset: { $type: 'dimension', $value: { value: 1, unit: 'rem' } } } } }],
    ];
    for (const [path, tree] of strays) {
      const root = await mkdtemp(join(tmpdir(), 'todae-motion-contract-'));
      temps.push(root);
      await writeFile(join(root, 'contract.json'), JSON.stringify(tree));
      await writeFile(
        join(root, 'resolver.json'),
        JSON.stringify({
          version: '2025.10',
          sets: { contract: { sources: [{ $ref: './contract.json' }], $extensions: { 'dev.todae': { layer: 'contract' } } } },
          modifiers: {},
          resolutionOrder: [{ $ref: '#/sets/contract' }],
        }),
      );
      await expect(buildCompanyTokens({ resolver: join(root, 'resolver.json'), base: TODAE }), path).rejects.toThrow(
        `set "contract" sources: token "${path}" belongs to Todae's modifier "motion", so override it in a context of the modifier named "motion"`,
      );
    }
  });

  it('writes a scoped theme that takes the nearest outer preset, with its spring fallbacks', async () => {
    const root = await mkdtemp(join(tmpdir(), 'todae-spring-scope-'));
    temps.push(root);
    await writeFile(join(root, 'resolver.json'), JSON.stringify({ version: '2025.10', sets: {}, modifiers: {}, resolutionOrder: [] }));
    const { css } = await buildCompanyTokens({ resolver: join(root, 'resolver.json'), base: TODAE, scope: '.acme' });
    // Outside @scope: a scope root with no data-motion takes the nearest preset around it.
    const nearest = '@scope ([data-motion="expressive"]) to ([data-motion]) {\n  :is(.acme):not([data-motion]) {\n';
    expect(css).toContain(nearest);
    expect(css.slice(css.indexOf(nearest), css.indexOf('}\n}', css.indexOf(nearest)))).toContain('--_todae-popover-motion-easing-enter: linear(');
    const supports = css.indexOf('@supports not (transition-timing-function: linear(0, 1)) {\n  @scope ([data-motion="expressive"]) to ([data-motion])');
    const reduced = css.indexOf('@media (prefers-reduced-motion: reduce) {\n  @scope ([data-motion="expressive"]) to ([data-motion])');
    expect(supports).toBeGreaterThan(css.indexOf(nearest));
    expect(reduced).toBeGreaterThan(supports);
    expect(css.slice(reduced, css.indexOf('}\n}', reduced))).toContain('--_todae-popover-motion-easing-enter: var(--todae-motion-easing-enter);');
    // A scope sets the switch for override springs on its own root and providers.
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\n {4}:scope[^{]*\{\n {6}--_todae--spring-reduced: var\(--todae-motion-easing-enter\);/);
  });
});

describe("Todae's motion modifier", () => {
  const ROLES = ['reveal', 'popup', 'window', 'panel', 'notice'];

  it('is data-motion, whose presets set the inputs of tokens re-declared on every provider', async () => {
    const graph = await buildTokensGraph(TODAE);
    for (const preset of ['standard', 'snappy', 'expressive', 'calm']) {
      expect(graph.css).toContain(`[data-motion="${preset}"] {\n  --_todae-`);
    }
    // standard is the default where no preset is set: the re-declared token's own value. It
    // re-resolves on every provider, so a ThemeProvider that overrides the core curve reaches it.
    const rescoped = graph.css.slice(graph.css.indexOf(':root,\n[data-appearance],\n[data-density],\n[data-motion] {'));
    expect(rescoped).toContain('  --todae-dialog-motion-easing-enter: var(--_todae-dialog-motion-easing-enter, var(--todae-motion-easing-enter));');
    expect(rescoped).toContain('  --todae-motion-popup-duration-enter: var(--_todae-motion-popup-duration-enter, var(--todae-motion-duration-moderate));');
    expect(graph.css).not.toContain(':root:not([data-motion])');
  });

  it('rejects an inputs modifier that also sets root, alias or colorScheme', async () => {
    const { parseExtension } = await import('./resolver.ts');
    const ext = (extra: Record<string, unknown>) => ({ $extensions: { 'dev.todae': { layer: 'motion', attribute: 'data-motion', inputs: true, ...extra } } });
    expect(parseExtension(ext({}), 'modifier', 'm').inputs).toBe(true);
    for (const key of ['root', 'alias', 'colorScheme']) {
      expect(() => parseExtension(ext({ [key]: true }), 'modifier', 'm'), key).toThrow(/an inputs modifier cannot set alias, root or colorScheme/);
    }
  });

  it('owns the role durations and the appear-and-go curves, in the motion layer', async () => {
    const { tokens } = await buildTokensGraph(TODAE);
    const standard = tokens.filter((t) => t.context === 'standard');
    for (const role of ROLES) {
      for (const phase of ['enter', 'exit']) {
        expect(standard.find((t) => t.path === `motion.${role}.duration.${phase}`)).toMatchObject({ layer: 'motion', entry: { kind: 'modifier', name: 'motion' } });
      }
    }
    expect(standard.find((t) => t.path === 'popover.motion.easing.enter')?.layer).toBe('motion');
    // State changes and loops keep their curves in the contract.
    for (const path of ['selection.motion.easing', 'tabs.motion.easing', 'control.motion.easing', 'skeleton.motion.easing', 'coachmark.motion.easing.move']) {
      expect(tokens.find((t) => t.path === path)?.layer, path).toBe('contract');
    }
  });

  it("keeps standard exactly as Graphite moved before presets: roles on today's steps and every curve on the core pair", async () => {
    const { tokens } = await buildTokensGraph(TODAE);
    const value = (path: string) => tokens.find((t) => t.path === path && t.context === 'standard')?.cssValue;
    const steps = { reveal: ['normal', 'normal'], popup: ['moderate', 'normal'], window: ['slow', 'normal'], panel: ['slow', 'moderate'], notice: ['normal', 'fast'] };
    for (const [role, [enter, exit]] of Object.entries(steps)) {
      expect(value(`motion.${role}.duration.enter`)).toBe(`var(--todae-motion-duration-${enter})`);
      expect(value(`motion.${role}.duration.exit`)).toBe(`var(--todae-motion-duration-${exit})`);
    }
    const curves = tokens.filter((t) => t.context === 'standard' && /\.motion\.easing\.(enter|exit)$/.test(t.path));
    expect(curves.length).toBeGreaterThan(20);
    for (const curve of curves) expect(curve.cssValue, curve.path).toBe(`var(--todae-motion-easing-${curve.path.endsWith('enter') ? 'enter' : 'exit'})`);
    expect(value('popover.motion.scale')).toBe('0.96');
    expect(value('dialog.motion.offset')).toBe('0.5rem');
  });

  it('changes the popover scale and dialog offset only in expressive', async () => {
    const { tokens } = await buildTokensGraph(TODAE);
    for (const path of ['popover.motion.scale', 'dialog.motion.offset']) {
      const standard = tokens.find((t) => t.path === path && t.context === 'standard')!.cssValue;
      for (const preset of ['snappy', 'calm']) expect(tokens.find((t) => t.path === path && t.context === preset)?.cssValue, `${preset} ${path}`).toBe(standard);
      expect(tokens.find((t) => t.path === path && t.context === 'expressive')?.cssValue, path).not.toBe(standard);
    }
  });

  it('puts springs only on enter curves, and never on a toast, whose neighbours move with it', async () => {
    const { tokens } = await buildTokensGraph(TODAE);
    const springs = tokens.filter((t) => t.type === 'linearEasing');
    expect(springs.length).toBeGreaterThan(0);
    for (const t of springs) {
      expect(t.path, t.path).toMatch(/\.motion\.easing\.enter$/);
      expect(t.path).not.toMatch(/^toast\./);
      expect(t.context).toBe('expressive');
    }
  });

  it('keeps every exit as long as its enter or shorter, in every preset', async () => {
    const { tokens } = await buildTokensGraph(TODAE);
    const core = new Map(tokens.filter((t) => t.path.startsWith('motion.duration.')).map((t) => [t.cssVar, t.cssValue]));
    const ms = (css: string) => Number.parseFloat(css.startsWith('var(') ? core.get(css.slice(4, -1))! : css);
    for (const preset of ['standard', 'snappy', 'expressive', 'calm']) {
      for (const role of ROLES) {
        const at = (phase: string) => ms(tokens.find((t) => t.path === `motion.${role}.duration.${phase}` && t.context === preset)!.cssValue);
        expect(at('exit'), `${preset} ${role}`).toBeLessThanOrEqual(at('enter'));
      }
    }
  });
});
