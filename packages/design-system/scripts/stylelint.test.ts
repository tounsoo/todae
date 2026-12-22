// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import stylelint from 'stylelint';
import { afterAll, describe, expect, it } from 'vitest';
import todaeStylelint, { createConfig, plugins, type TodaeStylelintConfig } from './stylelint.ts';

const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

async function lint(code: string, config: stylelint.Config = todaeStylelint, codeFilename = 'Component.module.css') {
  const res = await stylelint.lint({
    code,
    codeFilename,
    config,
  });
  return {
    errored: res.errored,
    warnings: res.results[0]?.warnings ?? [],
  };
}

describe('@tounsoo/todae/stylelint', () => {
  it('satisfies Stylelint Config and Plugin types directly and returns fresh plugin arrays', () => {
    const typedConfig: stylelint.Config = createConfig();
    const typedPlugin: stylelint.Plugin = plugins[0]!;
    expect(typedConfig.plugins).toHaveLength(5);
    expect(typedConfig.plugins).not.toBe(plugins);
    expect(typedPlugin.ruleName).toBe('todae/no-raw-value');
  });

  it('passes valid tokenized CSS and Tailwind CSS v4 layer setup with zero warnings', async () => {
    const css = `
      @layer theme, base;
      @layer todae;
      @layer components, utilities;
      @import url(tailwindcss);
      @import '@tounsoo/todae/todae.css';
      @import '@tounsoo/todae/tailwind.css';

      @theme inline {
        --color-brand-accent: var(--todae-color-accent-default);
        --spacing-card-pad: var(--todae-space-4);
      }

      .card {
        padding: var(--todae-space-4);
        margin: 0;
        color: var(--todae-color-fg-default);
        background-color: color-mix(in oklch, var(--todae-color-accent-default) 12%, transparent);
        border: var(--todae-border-width) solid var(--todae-color-border-default);
        border-radius: 50%;
        gap: calc(var(--todae-space-2) * 2);
        content: "Use --todae-fake-var in docs text";
      }

      .card:focus-visible {
        outline: var(--todae-focus-ring-width) solid var(--todae-color-accent-default);
        outline-offset: var(--todae-focus-ring-offset);
      }

      .card:disabled {
        color: var(--todae-button-fg-disabled);
        cursor: not-allowed;
      }

      .card:not(:disabled) {
        opacity: 0.9;
        cursor: pointer;
      }

      .card[aria-disabled='false' i] {
        opacity: 1;
        cursor: pointer;
      }

      @media screen and (forced-colors:active) {
        .card {
          border: 1px solid ButtonBorder;
          color: ButtonText;
        }
      }
    `;

    const result = await lint(css);
    expect(result.errored).toBe(false);
    expect(result.warnings).toEqual([]);
  });

  it('catches raw colors, lengths, radii, font sizes, and var() fallbacks, and honors allowValues', async () => {
    const bad = `
      .panel {
        color: #ff0000;
        background-color: oklch(0.5 0.1 200);
        padding: 12px;
        border-radius: 8px;
        font-size: 14px;
        border: 1px solid var(--todae-color-border-default, red);
      }
    `;
    const res = await lint(bad);
    expect(res.errored).toBe(true);
    expect(res.warnings.map((w) => w.rule)).toEqual([
      'todae/no-raw-value',
      'todae/no-raw-value',
      'todae/no-raw-value',
      'todae/no-raw-value',
      'todae/no-raw-value',
      'todae/no-raw-value',
      'todae/no-raw-value',
      'todae/no-raw-value',
      'todae/no-raw-value',
    ]);

    const allowed = await lint(`.badge { font-size: 1em; }`, createConfig({ allowValues: ['1em'] }));
    expect(allowed.warnings).toEqual([]);
  });

  it('catches disabled opacity and invalid disabled cursor', async () => {
    const bad = `
      .btn:disabled {
        opacity: 0.5;
        cursor: pointer;
      }
      .btn[aria-disabled='true'] {
        cursor: default;
      }
    `;
    const res = await lint(bad);
    expect(res.errored).toBe(true);
    expect(res.warnings.map((w) => w.rule)).toEqual([
      'todae/disabled-state',
      'todae/disabled-state',
      'todae/disabled-state',
    ]);
  });

  it('enforces focus ring tokens and supports file-scoped outlineExceptions', async () => {
    const bad = `
      .item:focus-visible {
        outline: 2px solid var(--todae-color-accent-default);
        outline-offset: 2px;
      }
    `;
    const res = await lint(bad);
    expect(res.errored).toBe(true);
    expect(res.warnings.map((w) => w.rule)).toEqual([
      'todae/no-raw-value',
      'todae/focus-ring-token',
      'todae/focus-ring-token',
    ]);

    const ok = await lint(
      `.item:focus-visible { outline: var(--todae-border-width) solid var(--todae-color-accent-default); outline-offset: calc(-1 * var(--todae-focus-ring-width)); }`,
      createConfig({
        outlineExceptions: [{ file: 'Custom.module.css', value: 'var(--todae-border-width) solid var(--todae-color-accent-default)' }],
      }),
      'Custom.module.css',
    );
    expect(ok.warnings).toEqual([]);
  });

  it('checks --todae-* variables including underscore/uppercase typos, company alias modifiers, and tokens.generated.css', async () => {
    const bad = `
      .box {
        color: var(--todae-color-fg-defalt);
        background-color: var(--todae-color-fg-default_hover);
        border-color: var(--todae-color-fg-Default);
        --todae-color-fg-default_hover: var(--todae-color-fg-default);
        --todae-space-999: var(--todae-space-4);
      }
    `;
    const res = await lint(bad);
    expect(res.errored).toBe(true);
    expect(res.warnings.map((w) => w.rule)).toEqual([
      'todae/known-token-var',
      'todae/known-token-var',
      'todae/known-token-var',
      'todae/known-token-var',
      'todae/known-token-var',
    ]);
    expect(res.warnings[0]?.text).toContain('--todae-color-fg-default');
    expect(res.warnings[1]?.text).toContain('--todae-color-fg-default_hover');
    expect(res.warnings[2]?.text).toContain('--todae-color-fg-Default');

    const dir = mkdtempSync(join(tmpdir(), 'todae-stylelint-'));
    tempDirs.push(dir);
    const catalogFile = join(dir, 'tokens.catalog.json');
    writeFileSync(
      catalogFile,
      JSON.stringify({
        version: 1,
        tokens: [
          { path: 'brand.ink', cssVar: '--todae-brand-ink' },
          {
            path: 'banner.promo.bg',
            cssVar: '--todae-banner-promo-bg',
            entry: { kind: 'modifier', name: 'bannerVariant', context: 'promo' },
          },
          { path: 'banner.base.radius', cssVar: '--todae-banner-base-radius' },
        ],
      }),
    );

    const companyCss = `
      .x {
        color: var(--todae-brand-ink);
        background-color: var(--todae-banner-bg);
        border-radius: var(--todae-banner-radius);
      }
    `;
    expect((await lint(companyCss, createConfig({ catalog: catalogFile }))).warnings).toEqual([]);
    expect((await lint('.x { color: var(--todae-brand-ink); }', createConfig({ catalog: ['--todae-brand-ink'] }))).warnings).toEqual([]);

    writeFileSync(
      catalogFile,
      JSON.stringify({
        version: 1,
        tokens: [{ path: 'brand.ink', cssVar: '--todae-brand-ink' }, { path: 'brand.fresh', cssVar: '--todae-brand-fresh' }],
      }),
    );
    expect((await lint('.x { color: var(--todae-brand-fresh); }', createConfig({ catalog: catalogFile }))).warnings).toEqual([]);

    const generatedCss = readFileSync(join(import.meta.dirname, '../src/styles/tokens.generated.css'), 'utf8');
    const declaredVars = [...new Set([...generatedCss.matchAll(/(--todae-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!))];
    expect(declaredVars.length).toBeGreaterThan(200);
    const allBuiltins = declaredVars.map((v, idx) => `.t${idx} { color: var(${v}); }`).join('\n');
    const builtinCheck = await lint(allBuiltins);
    expect(builtinCheck.warnings).toEqual([]);
  });

  it('enforces first-declaration CSS layer order and @theme inline for Tailwind v4', async () => {
    const missingOrder = `
      @import 'tailwindcss';
      @import '@tounsoo/todae/todae.css';
    `;
    const r1 = await lint(missingOrder);
    expect(r1.errored).toBe(true);
    expect(r1.warnings.map((w) => w.rule)).toEqual(['todae/tailwind-layer-order']);

    const wrongFirstOrder = `
      @layer todae, base, utilities;
      @layer theme, base, todae, components, utilities;
      @import 'tailwindcss';
      @import '@tounsoo/todae/todae.css';
    `;
    const r2 = await lint(wrongFirstOrder);
    expect(r2.errored).toBe(true);
    expect(r2.warnings.map((w) => w.rule)).toEqual(['todae/tailwind-layer-order']);

    const wrongBlockFirst = `
      @layer todae { .a { margin: 0; } }
      @layer theme, base, todae, components, utilities;
      @import 'tailwindcss';
      @import '@tounsoo/todae/todae.css';
    `;
    const r3 = await lint(wrongBlockFirst);
    expect(r3.errored).toBe(true);
    expect(r3.warnings.map((w) => w.rule)).toEqual(['todae/tailwind-layer-order']);

    const badTheme = `
      @theme {
        --color-accent: var(--todae-color-accent-default);
      }
    `;
    const r4 = await lint(badTheme);
    expect(r4.errored).toBe(true);
    expect(r4.warnings.map((w) => w.rule)).toEqual(['todae/tailwind-layer-order']);
  });

  it('supports stylelint-disable comments, warning severity, and functional severity/messages', async () => {
    const disabled = `
      /* stylelint-disable-next-line todae/no-raw-value */
      .x { padding: 10px; }
    `;
    const r1 = await lint(disabled);
    expect(r1.errored).toBe(false);
    expect(r1.warnings).toEqual([]);

    const warningConfig: TodaeStylelintConfig = {
      plugins: [...todaeStylelint.plugins],
      rules: {
        'todae/no-raw-value': [true, { severity: () => 'warning', message: () => 'Custom raw warning' }],
      },
    };
    const r2 = await lint('.x { padding: 10px; }', warningConfig);
    expect(r2.errored).toBe(false);
    expect(r2.warnings).toHaveLength(1);
    expect(r2.warnings[0]?.severity).toBe('warning');
    expect(r2.warnings[0]?.text).toContain('Custom raw warning');
  });
});
