import { THEME_OVERRIDE_KEYS, type ThemeColorValue, type ThemeOverride, type ThemeOverrideKey } from '@tounsoo/todae';
import { apcaContrast, clamp01, compositeSrgb, oklchToSrgb, type Rgb, type Rgba } from '../../../../packages/design-system/src/color/apca';

const STEP = 0.005;
const OVERRIDE_KEYS = new Set<string>(THEME_OVERRIDE_KEYS);
const DENSITY = new Set(['compact', 'spacious']);
const APPEARANCE = new Set(['light', 'dark']);
const RELATIVE_ALPHA = /^oklch\(from var\(--[\w-]+\) l c h \/ (?:var\((--[\w-]+)\)|([\d.]+))\)$/;
const SURFACES = ['color.bg.canvas', 'color.bg.surface', 'color.bg.subtle', 'color.bg.elevated'];

export type ContrastMode = 'light' | 'dark';
export type Oklch = { l: number; c: number; h: number; alpha: number };
export type ContrastRow = { path: string; context: string | null; ref: string | null; cssVar: string; cssValue: string };
export type ContrastPair = { fg: string; bg: string; min: number; over?: string };
export type ContrastFix = {
  path: ThemeOverrideKey;
  from: number;
  to: number;
  lc: number;
  value: ThemeColorValue;
};
export type ContrastResult = {
  pair: ContrastPair;
  lc: number;
  pass: boolean;
  fgCss: string;
  bgCss: string;
  fix: ContrastFix | null;
};
export type ContrastIndex = {
  byPath: Map<string, ContrastRow[]>;
  byVar: Map<string, ContrastRow>;
};

export const PLAYGROUND_PAIRS: readonly ContrastPair[] = SURFACES.flatMap((bg) => [
  { fg: 'tabs.indicator.color', bg, min: 30 },
  { fg: 'focus.ring', bg, min: 30 },
  { fg: 'selection.border.default', bg, min: 30 },
  { fg: 'tabs.fg.default', bg, min: 60 },
  { fg: 'tabs.fg.selected', bg, min: 60 },
]);

export const KEY_CONTRAST_KEYS: readonly string[] = [
  'color.fg.default|color.bg.canvas',
  'color.fg.muted|color.bg.surface',
  'color.on-accent|color.accent.default',
  'color.accent.default|color.bg.canvas',
  'button.primary.fg.default|button.primary.bg.default',
  'focus.ring|color.bg.canvas',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function declaredPairs(declarer: unknown, name: string): ContrastPair[] {
  const extensions = isRecord(declarer) ? declarer.$extensions : undefined;
  if (!isRecord(extensions) || !isRecord(extensions['dev.todae']) || !Array.isArray(extensions['dev.todae'].contrast)) {
    throw new Error(`resolver.json ${name} has no contrast list`);
  }
  return extensions['dev.todae'].contrast.flatMap((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.fg !== 'string' || typeof entry.bg !== 'string' || typeof entry.min !== 'number') {
      throw new Error(`resolver.json ${name} contrast entry is missing fg, bg, or min`);
    }
    const { fg, bg, min } = entry;
    if (entry.over === undefined) return [{ fg, bg, min }];
    if (!Array.isArray(entry.over) || !entry.over.every((surface) => typeof surface === 'string')) {
      throw new Error(`resolver.json ${name} contrast entry ${fg} on ${bg} has a bad over list`);
    }
    return (entry.over as string[]).map((over) => ({ fg, bg, min, over }));
  });
}

export function contractPairs(resolver: unknown): ContrastPair[] {
  if (!isRecord(resolver) || !isRecord(resolver.sets) || !isRecord(resolver.modifiers)) {
    throw new Error('resolver.json has no sets or modifiers');
  }
  return [
    ...declaredPairs(resolver.sets.contract, 'contract set'),
    ...declaredPairs(resolver.modifiers.appearance, 'appearance modifier'),
    ...PLAYGROUND_PAIRS,
  ];
}

export function tokenRows(catalog: unknown): ContrastRow[] {
  if (!isRecord(catalog) || !Array.isArray(catalog.tokens)) {
    throw new Error('tokens.generated.json has no tokens array');
  }
  return catalog.tokens.map((entry) => {
    if (!isRecord(entry) || typeof entry.path !== 'string' || typeof entry.cssVar !== 'string' || typeof entry.cssValue !== 'string') {
      throw new Error('tokens.generated.json has a row without path, cssVar or cssValue');
    }
    if (entry.context !== null && typeof entry.context !== 'string') throw new Error(`token ${entry.path} has a bad context`);
    if (entry.ref !== null && typeof entry.ref !== 'string') throw new Error(`token ${entry.path} has a bad ref`);
    return { path: entry.path, context: entry.context, ref: entry.ref, cssVar: entry.cssVar, cssValue: entry.cssValue };
  });
}

export function indexContrastRows(rows: readonly ContrastRow[]): ContrastIndex {
  const byPath = new Map<string, ContrastRow[]>();
  const byVar = new Map<string, ContrastRow>();
  for (const row of rows) {
    const existing = byPath.get(row.path);
    if (existing) existing.push(row);
    else byPath.set(row.path, [row]);
    if (!byVar.has(row.cssVar)) byVar.set(row.cssVar, row);
  }
  return { byPath, byVar };
}

function parseOklch(css: string): Oklch | null {
  const match = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(css);
  if (!match) return null;
  return { l: Number(match[1]), c: Number(match[2]), h: Number(match[3]), alpha: match[4] ? Number(match[4]) : 1 };
}

function overrideColor(value: ThemeOverride[keyof ThemeOverride] | undefined): Oklch | null {
  if (!value || Array.isArray(value) || typeof value !== 'object' || !('colorSpace' in value) || value.colorSpace !== 'oklch') {
    return null;
  }
  const [l, c, h] = value.components;
  return { l, c, h, alpha: value.alpha ?? 1 };
}

function sharedRow(row: ContrastRow): boolean {
  if (row.context !== null && DENSITY.has(row.context)) return false;
  return row.context === null || !APPEARANCE.has(row.context);
}

function rowFor(path: string, mode: ContrastMode, index: ContrastIndex): ContrastRow {
  const rows = index.byPath.get(path);
  const row = rows?.find((item) => item.context === mode) ?? rows?.find(sharedRow);
  if (!row) throw new Error(`no ${path}`);
  return row;
}

function resolveNumber(cssVar: string, mode: ContrastMode, overrides: ThemeOverride, index: ContrastIndex): number {
  const row = index.byVar.get(cssVar);
  if (!row) throw new Error(`no ${cssVar}`);
  const overridden = overrides[row.path as keyof ThemeOverride];
  if (typeof overridden === 'number') return overridden;
  const value = Number(rowFor(row.path, mode, index).cssValue);
  if (Number.isNaN(value)) throw new Error(`unparsed ${row.path}`);
  return value;
}

export function resolveColor(
  path: string,
  mode: ContrastMode,
  overrides: ThemeOverride,
  index: ContrastIndex,
  depth = 0,
): Oklch {
  if (depth > 30) throw new Error(`loop ${path}`);
  const overridden = overrideColor(overrides[path as keyof ThemeOverride]);
  if (overridden) return overridden;
  const row = rowFor(path, mode, index);
  if (row.ref) {
    const color = resolveColor(row.ref, mode, overrides, index, depth + 1);
    if (/^var\(--[\w-]+\)$/.test(row.cssValue)) return color;
    const relative = RELATIVE_ALPHA.exec(row.cssValue);
    if (!relative) throw new Error(`unparsed ${path} ${row.cssValue}`);
    return {
      ...color,
      alpha: relative[1] ? resolveNumber(relative[1], mode, overrides, index) : Number(relative[2]),
    };
  }
  const color = parseOklch(row.cssValue);
  if (!color) throw new Error(`unparsed ${path} ${row.cssValue}`);
  return color;
}

function toTheme(color: Oklch): ThemeColorValue {
  const alpha = clamp01(color.alpha);
  const value: ThemeColorValue = { colorSpace: 'oklch', components: [color.l, color.c, color.h] };
  if (alpha !== 1) value.alpha = alpha;
  return value;
}

function rgba(color: Oklch): Rgba {
  return [...oklchToSrgb(color), clamp01(color.alpha)];
}

function rgbToHex([r, g, b]: Readonly<Rgb>): string {
  return `#${[r, g, b]
    .map((channel) => Math.round(clamp01(channel) * 255).toString(16).padStart(2, '0'))
    .join('')}`;
}

function resolveCanvasRgb(mode: ContrastMode, overrides: ThemeOverride, index: ContrastIndex): Rgb {
  const canvas = resolveColor('color.bg.canvas', mode, overrides, index);
  const alpha = clamp01(canvas.alpha);
  if (alpha === 1) return oklchToSrgb(canvas);
  const base: Rgb = mode === 'dark' ? [0, 0, 0] : [1, 1, 1];
  return compositeSrgb([...oklchToSrgb(canvas), alpha], base);
}

function resolveBackgroundRgb(
  pair: ContrastPair,
  mode: ContrastMode,
  overrides: ThemeOverride,
  index: ContrastIndex,
  strict: boolean,
): Rgb {
  const back = resolveColor(pair.bg, mode, overrides, index);
  const backAlpha = clamp01(back.alpha);
  if (pair.over === undefined) {
    if (backAlpha !== 1) {
      if (strict) throw new Error(`"${pair.bg}" must be opaque, or list the surfaces it sits on in "over"`);
      const fallbackSurface: Rgb =
        pair.bg !== 'color.bg.canvas'
          ? resolveCanvasRgb(mode, overrides, index)
          : mode === 'dark'
            ? [0, 0, 0]
            : [1, 1, 1];
      return compositeSrgb(rgba(back), fallbackSurface);
    }
    return oklchToSrgb(back);
  }
  const surface = resolveColor(pair.over, mode, overrides, index);
  const surfaceAlpha = clamp01(surface.alpha);
  if (surfaceAlpha !== 1) {
    if (strict) throw new Error(`surface "${pair.over}" under "${pair.bg}" must be opaque`);
    const base: Rgb =
      pair.over !== 'color.bg.canvas'
        ? resolveCanvasRgb(mode, overrides, index)
        : mode === 'dark'
          ? [0, 0, 0]
          : [1, 1, 1];
    return compositeSrgb(rgba(back), compositeSrgb(rgba(surface), base));
  }
  return compositeSrgb(rgba(back), oklchToSrgb(surface));
}

function resolvePairColors(
  pair: ContrastPair,
  mode: ContrastMode,
  overrides: ThemeOverride,
  index: ContrastIndex,
  strict: boolean,
): { fg: Rgb; bg: Rgb; lc: number } {
  const bg = resolveBackgroundRgb(pair, mode, overrides, index, strict);
  const fg = compositeSrgb(rgba(resolveColor(pair.fg, mode, overrides, index)), bg);
  return { fg, bg, lc: Math.abs(apcaContrast(fg, bg)) };
}

export function pairLc(
  pair: ContrastPair,
  mode: ContrastMode,
  overrides: ThemeOverride,
  index: ContrastIndex,
  strict = false,
): number {
  return resolvePairColors(pair, mode, overrides, index, strict).lc;
}

function round3(value: number): number {
  return Number(value.toFixed(3));
}

export function formatLightness(value: number): string {
  return String(round3(value));
}

export function formatLc(lc: number, pass: boolean): string {
  return (pass ? lc : Math.floor(lc * 10) / 10).toFixed(1);
}

export function nearestFix(
  side: 'fg' | 'bg',
  pair: ContrastPair,
  mode: ContrastMode,
  overrides: ThemeOverride,
  index: ContrastIndex,
  strict = false,
): ContrastFix | null {
  const path = pair[side];
  if (!OVERRIDE_KEYS.has(path)) return null;
  const key = path as ThemeOverrideKey;
  const current = resolveColor(path, mode, overrides, index);
  const from = current.l;
  const tried = new Set<number>([round3(from)]);
  for (let step = 1; step <= 201; step++) {
    for (const raw of [from - step * STEP, from + step * STEP]) {
      const to = round3(clamp01(raw));
      if (tried.has(to)) continue;
      tried.add(to);
      const value = toTheme({ ...current, l: to });
      const next: ThemeOverride = { ...overrides, [key]: value };
      const lc = pairLc(pair, mode, next, index, strict);
      if (lc >= pair.min) return { path: key, from, to, lc, value };
    }
  }
  return null;
}

export function bestContrastFix(
  pair: ContrastPair,
  mode: ContrastMode,
  overrides: ThemeOverride,
  index: ContrastIndex,
  strict = false,
): ContrastFix | null {
  const fixes = (['fg', 'bg'] as const)
    .map((side) => nearestFix(side, pair, mode, overrides, index, strict))
    .filter((fix): fix is ContrastFix => fix !== null)
    .sort((a, b) => Math.abs(a.to - a.from) - Math.abs(b.to - b.from));
  return fixes[0] ?? null;
}

export function evaluateContrast(
  pairs: readonly ContrastPair[],
  mode: ContrastMode,
  overrides: ThemeOverride,
  index: ContrastIndex,
): ContrastResult[] {
  return pairs.map((pair) => {
    const { fg, bg, lc } = resolvePairColors(pair, mode, overrides, index, false);
    const pass = lc >= pair.min;
    return {
      pair,
      lc,
      pass,
      fgCss: rgbToHex(fg),
      bgCss: rgbToHex(bg),
      fix: pass ? null : bestContrastFix(pair, mode, overrides, index, false),
    };
  });
}

export function pairKey(pair: ContrastPair): string {
  return pair.over ? `${pair.fg}|${pair.bg}|${pair.over}` : `${pair.fg}|${pair.bg}`;
}
