import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import catalog from '@tounsoo/todae/tokens.json';
import { describe, expect, it } from 'vitest';
import { PRESETS } from '../../components/playground/presets';
import { playgroundPackage } from '../../components/playground/tokenPackage';
import { importThemeFromFiles, importThemeFromJson } from './importResolver';
import type { CatalogRow } from './overrides';
import { unzipFiles } from './zip';

const rows = (catalog as { tokens: CatalogRow[] }).tokens;

function readTree(dir: string, root = dir): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) Object.assign(out, readTree(full, root));
    else if (entry.name.endsWith('.json')) out[relative(root, full).replaceAll('\\', '/')] = readFileSync(full, 'utf8');
  }
  return out;
}

describe('importThemeFromJson', () => {
  it('imports flat override JSON with typed DTCG values and CSS strings', () => {
    const result = importThemeFromJson(
      JSON.stringify({
        'color.accent.default': '#0055ff',
        'radius.md': { value: 0.75, unit: 'rem' },
        'border.width': { value: 2, unit: 'px' },
        'unknown.token': 'ignored',
      }),
    );
    expect(result.appliedCount).toBe(3);
    expect(result.skippedTokens).toEqual(['unknown.token']);
    expect(result.light['radius.md']).toEqual({ value: 0.75, unit: 'rem' });
    expect(result.light['border.width']).toEqual({ value: 0.125, unit: 'rem' });
    expect(result.light['color.accent.default']).toMatchObject({ colorSpace: 'oklch' });
    expect(result.dark).toEqual(result.light);
  });

  it('imports split light and dark override JSON', () => {
    const result = importThemeFromJson(
      JSON.stringify({
        light: { 'color.accent.default': { colorSpace: 'oklch', components: [0.5, 0.1, 165] } },
        dark: { 'color.accent.default': { colorSpace: 'oklch', components: [0.8, 0.08, 165] } },
      }),
    );
    expect(result.appliedCount).toBe(1);
    expect(result.light['color.accent.default']).toEqual({ colorSpace: 'oklch', components: [0.5, 0.1, 165] });
    expect(result.dark['color.accent.default']).toEqual({ colorSpace: 'oklch', components: [0.8, 0.08, 165] });
    expect(result.skippedTokens).toEqual([]);
  });

  it('imports an inline DTCG resolver and reports missing external file refs', () => {
    const inline = importThemeFromJson(
      JSON.stringify({
        name: 'studio',
        version: '2025.10',
        sets: {
          core: {
            sources: [{ radius: { $type: 'dimension', md: { $value: { value: 0.5, unit: 'rem' } } } }],
          },
        },
        modifiers: {
          appearance: {
            contexts: {
              light: [{ color: { accent: { default: { $type: 'color', $value: { colorSpace: 'oklch', components: [0.52, 0.12, 220] } } } } }],
              dark: [{ color: { accent: { default: { $type: 'color', $value: { colorSpace: 'oklch', components: [0.78, 0.1, 220] } } } } }],
            },
          },
        },
        resolutionOrder: [{ $ref: '#/sets/core' }, { $ref: '#/modifiers/appearance' }],
      }),
    );
    expect(inline.name).toBe('studio');
    expect(inline.appliedCount).toBe(2);
    expect(inline.light['radius.md']).toEqual({ value: 0.5, unit: 'rem' });
    expect(inline.dark['color.accent.default']).toEqual({ colorSpace: 'oklch', components: [0.78, 0.1, 220] });

    const missing = importThemeFromJson(
      JSON.stringify({
        name: 'acme',
        version: '2025.10',
        sets: { core: { sources: [{ $ref: './core.json' }] } },
        resolutionOrder: [{ $ref: '#/sets/core' }],
      }),
    );
    expect(missing.appliedCount).toBe(0);
    expect(missing.missingFiles).toEqual(['./core.json']);
  });

  it('throws on invalid JSON or non-object root', () => {
    expect(() => importThemeFromJson('{bad')).toThrow('Input is not valid JSON.');
    expect(() => importThemeFromJson('[]')).toThrow('Expected a JSON object.');
  });
});

describe('importThemeFromFiles', () => {
  it('round-trips exported Playground token package ZIPs for every preset including split tokens', async () => {
    for (const preset of PRESETS.filter((candidate) => candidate.id !== 'graphite')) {
      const pkg = playgroundPackage({
        name: preset.id,
        presetName: preset.name,
        light: preset.light,
        dark: preset.dark,
      });
      const files = await unzipFiles(pkg.zip);
      const imported = importThemeFromFiles(files, rows);
      expect(imported.name, preset.id).toBe(preset.id);
      expect(imported.missingFiles, preset.id).toEqual([]);
      expect(imported.skippedTokens, preset.id).toEqual([]);
      for (const [key, value] of Object.entries(preset.light)) {
        expect(imported.light[key as keyof typeof imported.light], `${preset.id}.light.${key}`).toEqual(value);
      }
      expect(imported.dark['color.accent.default'], `${preset.id}.dark.accent`).toEqual(preset.dark['color.accent.default']);
      expect(imported.dark['color.bg.canvas'], `${preset.id}.dark.canvas`).toEqual(preset.dark['color.bg.canvas']);
    }
  });

  it('imports the real Fernway example resolver and skips only custom Fernway tokens', () => {
    const fernwayDir = join(import.meta.dirname, '../../../../examples/fernway/tokens');
    const files = readTree(fernwayDir);
    const imported = importThemeFromFiles(files, rows);
    expect(imported.name).toBe('fernway');
    expect(imported.missingFiles).toEqual([]);
    expect(imported.appliedCount).toBeGreaterThan(10);
    expect(imported.light['color.accent.default']).toBeDefined();
    expect(imported.dark['color.accent.default']).toBeDefined();
    expect(imported.light['color.accent.default']).not.toEqual(imported.dark['color.accent.default']);
    expect(imported.light['radius.md']).toBeDefined();
    expect(imported.skippedTokens.some((path) => path.startsWith('fernway.'))).toBe(true);
  });

  it('matches flat multi-file selections without directory prefixes and guards alias cycles', () => {
    const imported = importThemeFromFiles(
      {
        'resolver.json': JSON.stringify({
          name: 'flat',
          version: '2025.10',
          sets: {
            core: { sources: [{ $ref: './nested/core.json' }] },
          },
          modifiers: {
            appearance: {
              contexts: {
                light: [{ $ref: './appearance/light.json' }],
                dark: [{ $ref: './appearance/dark.json' }],
              },
            },
          },
          resolutionOrder: [{ $ref: '#/sets/core' }, { $ref: '#/modifiers/appearance' }],
        }),
        'core.json': JSON.stringify({
          radius: {
            md: { $type: 'dimension', $value: '{radius.sm}' },
            sm: { $type: 'dimension', $value: { value: 0.25, unit: 'rem' } },
          },
          cycle: {
            a: { $type: 'color', $value: { $ref: '#/cycle/b/$value' } },
            b: { $type: 'color', $value: { $ref: '#/cycle/a/$value' } },
          },
        }),
        'light.json': JSON.stringify({
          color: {
            accent: { default: { $type: 'color', $value: { $ref: '#/cycle/a/$value' } } },
          },
        }),
        'dark.json': JSON.stringify({
          color: {
            accent: { default: { $type: 'color', $value: { colorSpace: 'oklch', components: [0.8, 0.1, 150] } } },
          },
        }),
      },
      rows,
    );
    expect(imported.missingFiles).toEqual([]);
    expect(imported.light['radius.md']).toEqual({ value: 0.25, unit: 'rem' });
    expect(imported.light['color.accent.default']).toBeUndefined();
    expect(imported.dark['color.accent.default']).toEqual({ colorSpace: 'oklch', components: [0.8, 0.1, 150] });
    expect(imported.skippedTokens).toContain('color.accent.default');
  });

  it('propagates company overrides through catalog aliases, picks comfortable density, accepts negative font.letter-spacing.default, and ignores macOS AppleDouble files', () => {
    const imported = importThemeFromFiles(
      {
        '__MACOSX/._theme.json': 'binary-junk',
        'resolver.json': JSON.stringify({
          name: 'acme',
          version: '2025.10',
          sets: {
            core: {
              sources: [
                {
                  font: {
                    'letter-spacing': { default: { $type: 'dimension', $value: { value: -0.02, unit: 'rem' } } },
                  },
                  color: {
                    gray: { 900: { $type: 'color', $value: { colorSpace: 'oklch', components: [0.22, 0.04, 155] } } },
                  },
                },
              ],
            },
            contract: {
              sources: [
                {
                  card: {
                    border: { $type: 'color', $value: { $ref: '#/color/fg/default/$value' } },
                    padding: { $type: 'dimension', $value: { $ref: '#/space/control/x/$value' } },
                  },
                },
              ],
            },
          },
          resolutionOrder: [{ $ref: '#/sets/core' }, { $ref: '#/sets/contract' }],
        }),
      },
      rows,
    );
    expect(imported.light['font.letter-spacing.default']).toEqual({ value: -0.02, unit: 'rem' });
    expect(imported.light['card.border']).toEqual({ colorSpace: 'oklch', components: [0.22, 0.04, 155] });
    expect(imported.light['card.padding']).toEqual({ value: 0.75, unit: 'rem' });

    const singleWithMacOs = importThemeFromFiles({
      '__MACOSX/._overrides.json': 'junk',
      'overrides.json': JSON.stringify({ 'radius.md': { value: 0.5, unit: 'rem' } }),
    });
    expect(singleWithMacOs.appliedCount).toBe(1);
    expect(singleWithMacOs.light['radius.md']).toEqual({ value: 0.5, unit: 'rem' });
  });
});
