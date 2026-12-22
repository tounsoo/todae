import { describe, expect, it } from 'vitest';
import { KEY_CONTRAST_KEYS, evaluateContrast, formatLc, pairKey } from './contrastAudit';
import { loadContrastData } from './contrastData';

describe('evaluateContrast', () => {
  it('passes all default light and dark Todae pairs and includes all featured pairs', () => {
    const { pairs, index } = loadContrastData();
    const keys = new Set(pairs.map(pairKey));
    for (const featured of KEY_CONTRAST_KEYS) expect(keys.has(featured), featured).toBe(true);

    for (const mode of ['light', 'dark'] as const) {
      const results = evaluateContrast(pairs, mode, {}, index);
      expect(results.length).toBeGreaterThan(80);
      expect(results.filter((item) => !item.pass)).toEqual([]);
    }
  });

  it('detects failing contrast and proposes a lightness fix that passes the pair', () => {
    const { pairs, index } = loadContrastData();
    const overrides = {
      'color.accent.default': { colorSpace: 'oklch' as const, components: [0.88, 0.08, 165] as const },
    };
    const results = evaluateContrast(pairs, 'light', overrides, index);
    const accentPair = results.find((item) => pairKey(item.pair) === 'color.on-accent|color.accent.default');
    expect(accentPair).toBeDefined();
    expect(accentPair!.pass).toBe(false);
    expect(accentPair!.fix).not.toBeNull();
    expect(accentPair!.fix!.lc).toBeGreaterThanOrEqual(accentPair!.pair.min);

    const fixed = { ...overrides, [accentPair!.fix!.path]: accentPair!.fix!.value };
    const after = evaluateContrast(pairs, 'light', fixed, index).find(
      (item) => pairKey(item.pair) === 'color.on-accent|color.accent.default',
    );
    expect(after!.pass).toBe(true);
  });

  it('handles translucent and out-of-range opacity overrides gracefully without NaN or malformed hex', () => {
    const { pairs, index } = loadContrastData();
    const results = evaluateContrast(
      pairs,
      'light',
      {
        'color.bg.surface': { colorSpace: 'oklch', components: [0.95, 0.01, 200], alpha: 0.5 },
        'color.bg.canvas': { colorSpace: 'oklch', components: [0.98, 0.01, 200], alpha: 0.8 },
        'opacity.20': 2,
        'opacity.8': -0.5,
      },
      index,
    );
    expect(results.length).toBe(pairs.length);
    for (const item of results) {
      expect(Number.isFinite(item.lc)).toBe(true);
      expect(item.fgCss).toMatch(/^#[0-9a-f]{6}$/);
      expect(item.bgCss).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('floors failing Lc values so values just below a threshold never display as passing', () => {
    expect(formatLc(59.96, false)).toBe('59.9');
    expect(formatLc(60.0, true)).toBe('60.0');
  });
});
