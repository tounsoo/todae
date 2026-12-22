import {
  THEME_OVERRIDE_KEYS,
  parseThemeValue,
  themeOverrideType,
  type ThemeColorValue,
  type ThemeDimensionValue,
  type ThemeDurationValue,
  type ThemeLengthValue,
  type ThemeLinearEasingValue,
  type ThemeOverride,
  type ThemeOverrideKey,
  type ThemeOverrideValue,
  type ThemeShadowLayer,
} from '@tounsoo/todae';
import type { CatalogRow } from './overrides';
import { ownRoot } from './package';

export type ImportedTheme = {
  light: ThemeOverride;
  dark: ThemeOverride;
  name?: string;
  appliedCount: number;
  skippedTokens: string[];
  missingFiles: string[];
};

type RawToken = {
  value: unknown;
  type?: string;
};

type Side = 'light' | 'dark';

const OVERRIDE_KEYS = new Set<string>(THEME_OVERRIDE_KEYS);
const POINTER = /^#\/(.+)\/\$value(?:\/(components\/[0-2]|alpha))?$/;
const CURLY = /^\{([a-z0-9][a-z0-9._-]*)\}$/i;
const FONT_FAMILY = /^[A-Za-z0-9][A-Za-z0-9 _-]*$/;
const TEXT_TRANSFORMS = new Set(['none', 'uppercase', 'lowercase', 'capitalize']);
const OKLCH_CSS = /^oklch\(\s*(-?\d*\.?\d+)\s+(-?\d*\.?\d+)\s+(-?\d*\.?\d+)(?:\s*\/\s*(-?\d*\.?\d+))?\s*\)$/;
const RELATIVE_OKLCH = /^oklch\(from var\((--todae-[a-z0-9-]+)\) l c h \/ (?:var\((--todae-[a-z0-9-]+)\)|([\d.]+))\)$/;
const CSS_VAR = /^var\((--todae-[a-z0-9-]+)\)$/;
const PX_CSS = /^(-?\d*\.?\d+)px$/;
const MAX_DEPTH = 32;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizePath(path: string): string {
  const parts = path.replaceAll('\\', '/').replace(/^\.\//, '').replace(/^\/+/, '').split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (out.length > 0 && out[out.length - 1] !== '..') out.pop();
      else out.push('..');
    } else {
      out.push(part);
    }
  }
  return out.join('/');
}

function dirname(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

function joinRelative(baseDir: string, ref: string): string {
  return normalizePath(baseDir ? `${baseDir}/${ref}` : ref);
}

function isColorValue(value: unknown): value is ThemeColorValue {
  if (!isRecord(value) || value.colorSpace !== 'oklch' || !Array.isArray(value.components) || value.components.length !== 3) {
    return false;
  }
  const [l, c, h] = value.components;
  if (!isFiniteNumber(l) || !isFiniteNumber(c) || !isFiniteNumber(h)) return false;
  if (l < 0 || l > 1 || c < 0) return false;
  if (value.alpha !== undefined && (!isFiniteNumber(value.alpha) || value.alpha < 0 || value.alpha > 1)) return false;
  return true;
}

function isLengthValue(value: unknown): value is ThemeLengthValue {
  return (
    isRecord(value) &&
    isFiniteNumber(value.value) &&
    (value.unit === 'px' || value.unit === 'rem')
  );
}

function normalizeShadowLayer(value: unknown): ThemeShadowLayer | null {
  if (!isRecord(value)) return null;
  if (value.inset !== undefined && typeof value.inset !== 'boolean') return null;
  const color = normalizeColor(value.color);
  if (!color) return null;
  if (!isLengthValue(value.offsetX) || !isLengthValue(value.offsetY) || !isLengthValue(value.blur) || !isLengthValue(value.spread)) {
    return null;
  }
  if (value.blur.value < 0) return null;
  const layer: ThemeShadowLayer = {
    color,
    offsetX: { value: value.offsetX.value, unit: value.offsetX.unit },
    offsetY: { value: value.offsetY.value, unit: value.offsetY.unit },
    blur: { value: value.blur.value, unit: value.blur.unit },
    spread: { value: value.spread.value, unit: value.spread.unit },
  };
  if (value.inset) layer.inset = true;
  return layer;
}

function normalizeColor(value: unknown): ThemeColorValue | null {
  if (typeof value === 'string') {
    const parsed = parseThemeValue('color.accent.default', value);
    return parsed && isColorValue(parsed) ? parsed : null;
  }
  if (!isColorValue(value)) return null;
  const out: ThemeColorValue = {
    colorSpace: 'oklch',
    components: [value.components[0], value.components[1], value.components[2]],
  };
  if (value.alpha !== undefined && value.alpha !== 1) out.alpha = value.alpha;
  return out;
}

function normalizeLinearEasing(value: unknown): ThemeLinearEasingValue | null {
  if (!isRecord(value) || !Array.isArray(value.points) || value.points.length < 2) return null;
  if (!value.points.every(isFiniteNumber)) return null;
  if (value.points[0] !== 0 || value.points[value.points.length - 1] !== 1) return null;
  return { points: [...value.points] };
}

function normalizeCubicBezier(value: unknown): readonly [number, number, number, number] | null {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(isFiniteNumber)) return null;
  const [x1, y1, x2, y2] = value as [number, number, number, number];
  if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) return null;
  return [x1, y1, x2, y2];
}

function coerceOverrideValue(key: ThemeOverrideKey, value: unknown): ThemeOverrideValue | null {
  const type = themeOverrideType(key);
  if (typeof value === 'string') {
    if (type === 'fontFamily') return FONT_FAMILY.test(value) ? value : parseThemeValue(key, value);
    if (type === 'textTransform') return TEXT_TRANSFORMS.has(value) ? (value as ThemeOverrideValue) : null;
    return parseThemeValue(key, value);
  }
  if (type === 'color') return normalizeColor(value);
  if (type === 'dimension') {
    if (!isRecord(value) || !isFiniteNumber(value.value)) return null;
    let remValue: number;
    if (value.unit === 'rem') remValue = value.value;
    else if (value.unit === 'px') remValue = Number((value.value / 16).toFixed(4));
    else return null;
    if (!key.split('.').includes('letter-spacing') && remValue < 0) return null;
    const out: ThemeDimensionValue = { value: remValue, unit: 'rem' };
    return out;
  }
  if (type === 'duration') {
    if (!isRecord(value) || !isFiniteNumber(value.value) || value.value < 0) return null;
    if (value.unit !== 'ms' && value.unit !== 's') return null;
    const out: ThemeDurationValue = { value: value.value, unit: value.unit };
    return out;
  }
  if (type === 'fontWeight') {
    return isFiniteNumber(value) && Number.isInteger(value) && value >= 1 && value <= 1000 ? value : null;
  }
  if (type === 'number') {
    return isFiniteNumber(value) ? value : null;
  }
  if (type === 'cubicBezier') {
    const bezier = normalizeCubicBezier(value);
    if (bezier) return bezier;
    if (key !== 'motion.easing.enter') return normalizeLinearEasing(value);
    return null;
  }
  if (type === 'linearEasing') {
    return normalizeLinearEasing(value);
  }
  if (type === 'fontFamily') {
    if (Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string' && FONT_FAMILY.test(item))) {
      return [...value];
    }
    return null;
  }
  if (type === 'shadow') {
    if (Array.isArray(value)) {
      if (value.length === 0) return null;
      const layers: ThemeShadowLayer[] = [];
      for (const item of value) {
        const layer = normalizeShadowLayer(item);
        if (!layer) return null;
        layers.push(layer);
      }
      return layers;
    }
    return normalizeShadowLayer(value);
  }
  return null;
}

function flattenTokens(node: unknown, prefix: string, inheritedType: string | undefined, target: Map<string, RawToken>): void {
  if (!isRecord(node)) return;
  const groupType = typeof node.$type === 'string' ? node.$type : inheritedType;
  if ('$value' in node) {
    if (prefix) target.set(prefix, { value: node.$value, type: groupType });
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith('$')) continue;
    flattenTokens(child, prefix ? `${prefix}.${key}` : key, groupType, target);
  }
}

function pickCatalogRow(rows: readonly CatalogRow[], side: Side): CatalogRow | undefined {
  return (
    rows.find((item) => item.context === side) ??
    rows.find((item) => item.context === null) ??
    rows.find((item) => item.context === 'comfortable') ??
    rows.find((item) => item.context === 'standard') ??
    rows[0]
  );
}

function resolvePathValue(
  targetPath: string,
  side: Side,
  sideTokens: Map<string, RawToken>,
  byPath: Map<string, CatalogRow[]>,
  byVar: Map<string, string>,
  referencedHelpers: Set<string>,
  stack: Set<string>,
): unknown {
  if (stack.size > MAX_DEPTH || stack.has(targetPath)) return undefined;
  if (!OVERRIDE_KEYS.has(targetPath) && sideTokens.has(targetPath)) referencedHelpers.add(targetPath);

  const nextStack = new Set(stack);
  nextStack.add(targetPath);

  const local = sideTokens.get(targetPath);
  if (local) {
    return unwindValue(local.value, side, sideTokens, byPath, byVar, referencedHelpers, nextStack);
  }
  return catalogFallbackValue(targetPath, side, sideTokens, byPath, byVar, referencedHelpers, nextStack);
}

function catalogFallbackValue(
  path: string,
  side: Side,
  sideTokens: Map<string, RawToken>,
  byPath: Map<string, CatalogRow[]>,
  byVar: Map<string, string>,
  referencedHelpers: Set<string>,
  stack: Set<string>,
): unknown {
  if (stack.size > MAX_DEPTH) return undefined;
  const rows = byPath.get(path);
  if (!rows || rows.length === 0) return undefined;
  const row = pickCatalogRow(rows, side);
  if (!row) return undefined;
  if (row.ref) {
    const targetVar = CSS_VAR.exec(row.cssValue);
    if (targetVar) return resolvePathValue(row.ref, side, sideTokens, byPath, byVar, referencedHelpers, stack);
    const relative = RELATIVE_OKLCH.exec(row.cssValue);
    if (relative) {
      const originPath = byVar.get(relative[1] as string);
      const origin = originPath
        ? resolvePathValue(originPath, side, sideTokens, byPath, byVar, referencedHelpers, stack)
        : undefined;
      if (isColorValue(origin)) {
        const alphaVar = relative[2] ? byVar.get(relative[2]) : undefined;
        const alpha = alphaVar
          ? resolvePathValue(alphaVar, side, sideTokens, byPath, byVar, referencedHelpers, stack)
          : Number(relative[3]);
        if (isFiniteNumber(alpha)) {
          return { colorSpace: 'oklch', components: [...origin.components], alpha };
        }
      }
    }
  }
  const oklch = OKLCH_CSS.exec(row.cssValue);
  if (oklch) {
    const color: ThemeColorValue = {
      colorSpace: 'oklch',
      components: [Number(oklch[1]), Number(oklch[2]), Number(oklch[3])],
    };
    if (oklch[4] !== undefined) color.alpha = Number(oklch[4]);
    return color;
  }
  if (OVERRIDE_KEYS.has(path)) {
    const parsed = parseThemeValue(path as ThemeOverrideKey, row.cssValue);
    if (parsed !== null) return parsed;
  }
  const px = PX_CSS.exec(row.cssValue.trim());
  if (px) return { value: Number(px[1]), unit: 'px' };
  const num = Number(row.cssValue);
  if (row.cssValue.trim() !== '' && Number.isFinite(num)) return num;
  return row.cssValue;
}

function resolveRefTarget(
  rawRef: string,
  side: Side,
  sideTokens: Map<string, RawToken>,
  byPath: Map<string, CatalogRow[]>,
  byVar: Map<string, string>,
  referencedHelpers: Set<string>,
  stack: Set<string>,
): unknown {
  let targetPath: string | null = null;
  let subField: string | undefined;
  const pointer = POINTER.exec(rawRef);
  if (pointer) {
    targetPath = (pointer[1] as string).split('/').join('.');
    subField = pointer[2];
  } else {
    const curly = CURLY.exec(rawRef.trim());
    if (curly) targetPath = curly[1] as string;
  }
  if (!targetPath) return undefined;
  const resolved = resolvePathValue(targetPath, side, sideTokens, byPath, byVar, referencedHelpers, stack);
  if (resolved === undefined) return undefined;
  if (!subField) return resolved;
  if (subField === 'alpha' && isRecord(resolved)) return resolved.alpha ?? 1;
  if (subField.startsWith('components/') && isRecord(resolved) && Array.isArray(resolved.components)) {
    const idx = Number(subField.slice('components/'.length));
    return resolved.components[idx];
  }
  return undefined;
}

function unwindValue(
  value: unknown,
  side: Side,
  sideTokens: Map<string, RawToken>,
  byPath: Map<string, CatalogRow[]>,
  byVar: Map<string, string>,
  referencedHelpers: Set<string>,
  stack: Set<string>,
): unknown {
  if (stack.size > MAX_DEPTH) return undefined;
  if (typeof value === 'string') {
    if (CURLY.test(value.trim())) {
      return resolveRefTarget(value, side, sideTokens, byPath, byVar, referencedHelpers, stack);
    }
    return value;
  }
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    for (const item of value) {
      const next = unwindValue(item, side, sideTokens, byPath, byVar, referencedHelpers, stack);
      if (next === undefined) return undefined;
      out.push(next);
    }
    return out;
  }
  if (isRecord(value)) {
    if (typeof value.$ref === 'string') {
      return resolveRefTarget(value.$ref, side, sideTokens, byPath, byVar, referencedHelpers, stack);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const next = unwindValue(v, side, sideTokens, byPath, byVar, referencedHelpers, stack);
      if (next === undefined) return undefined;
      out[k] = next;
    }
    return out;
  }
  return value;
}

function isResolverObject(doc: Record<string, unknown>): boolean {
  return isRecord(doc.sets) || isRecord(doc.modifiers) || Array.isArray(doc.resolutionOrder);
}

function lookupFile(
  normalizedFiles: Map<string, string>,
  baseDir: string,
  ref: string,
): { path: string; content: string } | null {
  const resolved = joinRelative(baseDir, ref);
  const direct = normalizedFiles.get(resolved);
  if (direct !== undefined) return { path: resolved, content: direct };
  const stripped = normalizePath(ref);
  const byStripped = normalizedFiles.get(stripped);
  if (byStripped !== undefined) return { path: stripped, content: byStripped };
  const basename = stripped.split('/').pop();
  if (!basename) return null;
  const suffixMatches: [string, string][] = [];
  for (const [path, content] of normalizedFiles) {
    if (path === basename || path.endsWith(`/${basename}`)) suffixMatches.push([path, content]);
  }
  if (suffixMatches.length === 1) {
    const [path, content] = suffixMatches[0] as [string, string];
    return { path, content };
  }
  return null;
}

function collectSources(
  sources: unknown,
  baseDir: string,
  normalizedFiles: Map<string, string>,
  target: Map<string, RawToken>,
  missingFiles: Set<string>,
): void {
  if (!Array.isArray(sources)) return;
  for (const source of sources) {
    if (!isRecord(source)) continue;
    if (typeof source.$ref === 'string') {
      const found = lookupFile(normalizedFiles, baseDir, source.$ref);
      if (!found) {
        missingFiles.add(source.$ref);
        continue;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(found.content);
      } catch {
        throw new Error(`"${found.path}" is not valid JSON.`);
      }
      flattenTokens(parsed, '', undefined, target);
    } else {
      flattenTokens(source, '', undefined, target);
    }
  }
}

function importOverrideObject(doc: Record<string, unknown>): ImportedTheme {
  const keys = Object.keys(doc);
  const hasAppearanceSplit =
    keys.length > 0 &&
    keys.every((k) => k === 'light' || k === 'dark') &&
    keys.every((k) => isRecord(doc[k]));
  const rawLight = hasAppearanceSplit ? (isRecord(doc.light) ? doc.light : {}) : doc;
  const rawDark = hasAppearanceSplit ? (isRecord(doc.dark) ? doc.dark : {}) : doc;

  const light: ThemeOverride = {};
  const dark: ThemeOverride = {};
  const skipped = new Set<string>();
  const applied = new Set<string>();

  for (const [source, target] of [
    [rawLight, light],
    [rawDark, dark],
  ] as const) {
    for (const [path, raw] of Object.entries(source)) {
      if (!OVERRIDE_KEYS.has(path)) {
        skipped.add(path);
        continue;
      }
      const key = path as ThemeOverrideKey;
      const coerced = coerceOverrideValue(key, raw);
      if (coerced === null) {
        skipped.add(path);
        continue;
      }
      target[key] = coerced;
      applied.add(path);
    }
  }

  return {
    light,
    dark,
    appliedCount: applied.size,
    skippedTokens: [...skipped].sort(),
    missingFiles: [],
  };
}

function importResolverDocument(
  doc: Record<string, unknown>,
  baseDir: string,
  normalizedFiles: Map<string, string>,
  catalog: readonly CatalogRow[],
): ImportedTheme {
  const sets = isRecord(doc.sets) ? doc.sets : {};
  const modifiers = isRecord(doc.modifiers) ? doc.modifiers : {};
  const lightTokens = new Map<string, RawToken>();
  const darkTokens = new Map<string, RawToken>();
  const appearancePaths = new Set<string>();
  const missingFiles = new Set<string>();

  const collectShared = (sources: unknown) => {
    const batch = new Map<string, RawToken>();
    collectSources(sources, baseDir, normalizedFiles, batch, missingFiles);
    for (const [k, v] of batch) {
      lightTokens.set(k, v);
      darkTokens.set(k, v);
    }
  };

  const order: string[] = [];
  if (Array.isArray(doc.resolutionOrder)) {
    for (const entry of doc.resolutionOrder) {
      if (isRecord(entry) && typeof entry.$ref === 'string') order.push(entry.$ref);
    }
  } else {
    for (const name of Object.keys(sets)) order.push(`#/sets/${name}`);
    for (const name of Object.keys(modifiers)) order.push(`#/modifiers/${name}`);
  }

  for (const ref of order) {
    if (ref.startsWith('#/sets/')) {
      const name = ref.slice('#/sets/'.length);
      const set = sets[name];
      if (isRecord(set)) collectShared(set.sources);
    } else if (ref.startsWith('#/modifiers/')) {
      const name = ref.slice('#/modifiers/'.length);
      const mod = modifiers[name];
      if (!isRecord(mod) || !isRecord(mod.contexts)) continue;
      if (name === 'appearance') {
        const lightBatch = new Map<string, RawToken>();
        const darkBatch = new Map<string, RawToken>();
        collectSources(mod.contexts.light, baseDir, normalizedFiles, lightBatch, missingFiles);
        collectSources(mod.contexts.dark, baseDir, normalizedFiles, darkBatch, missingFiles);
        for (const [k, v] of lightBatch) {
          lightTokens.set(k, v);
          appearancePaths.add(k);
        }
        for (const [k, v] of darkBatch) {
          darkTokens.set(k, v);
          appearancePaths.add(k);
        }
      } else if (name === 'motion' || name === 'density') {
        const fallbackKey = name === 'motion' ? 'standard' : 'comfortable';
        const defaultContext =
          typeof mod.default === 'string' && mod.contexts[mod.default]
            ? mod.contexts[mod.default]
            : mod.contexts[fallbackKey];
        collectShared(defaultContext);
      } else if (
        name === 'buttonVariant' ||
        (isRecord(mod.$extensions) && isRecord(mod.$extensions['dev.todae']) && mod.$extensions['dev.todae'].alias === true)
      ) {
        for (const sources of Object.values(mod.contexts)) collectShared(sources);
      }
    }
  }

  const byPath = new Map<string, CatalogRow[]>();
  const byVar = new Map<string, string>();
  for (const row of catalog) {
    const existing = byPath.get(row.path);
    if (existing) existing.push(row);
    else byPath.set(row.path, [row]);
    byVar.set(row.cssVar, row.path);
  }

  const light: ThemeOverride = {};
  const dark: ThemeOverride = {};
  const skipped = new Set<string>();
  const applied = new Set<string>();
  const referencedHelpers = new Set<string>();

  const name = typeof doc.name === 'string' && doc.name.trim() ? doc.name.trim() : undefined;
  const splitPrefix = name ? `${ownRoot(name)}.` : null;

  for (const [side, merged, target] of [
    ['light', lightTokens, light],
    ['dark', darkTokens, dark],
  ] as const) {
    for (const [path, raw] of merged) {
      if (!OVERRIDE_KEYS.has(path)) continue;
      const key = path as ThemeOverrideKey;
      const unwound = unwindValue(raw.value, side, merged, byPath, byVar, referencedHelpers, new Set([path]));
      const coerced = unwound === undefined ? null : coerceOverrideValue(key, unwound);
      if (coerced === null) {
        skipped.add(path);
        continue;
      }
      target[key] = coerced;
      applied.add(path);
    }
    if (splitPrefix) {
      for (const [path, raw] of merged) {
        if (!appearancePaths.has(path) || !path.startsWith(splitPrefix)) continue;
        const base = path.slice(splitPrefix.length);
        if (!OVERRIDE_KEYS.has(base) || !merged.has(base)) continue;
        const key = base as ThemeOverrideKey;
        const unwound = unwindValue(raw.value, side, merged, byPath, byVar, referencedHelpers, new Set([path]));
        const coerced = unwound === undefined ? null : coerceOverrideValue(key, unwound);
        if (coerced !== null) {
          target[key] = coerced;
          applied.add(base);
          skipped.delete(base);
          referencedHelpers.add(path);
        }
      }
    }
  }

  for (const path of new Set([...lightTokens.keys(), ...darkTokens.keys()])) {
    if (!OVERRIDE_KEYS.has(path) && !referencedHelpers.has(path)) skipped.add(path);
  }

  return {
    light,
    dark,
    ...(name ? { name } : {}),
    appliedCount: applied.size,
    skippedTokens: [...skipped].sort(),
    missingFiles: [...missingFiles].sort(),
  };
}

function isMetadataFile(path: string): boolean {
  const segments = path.split('/');
  const base = segments[segments.length - 1] ?? '';
  return segments.includes('__MACOSX') || base.startsWith('._');
}

export function importThemeFromJson(text: string, catalog: readonly CatalogRow[] = []): ImportedTheme {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Input is not valid JSON.');
  }
  if (!isRecord(parsed)) throw new Error('Expected a JSON object.');
  if (isResolverObject(parsed)) {
    return importResolverDocument(parsed, '', new Map([['resolver.json', text]]), catalog);
  }
  return importOverrideObject(parsed);
}

export function importThemeFromFiles(
  files: Readonly<Record<string, string>>,
  catalog: readonly CatalogRow[] = [],
): ImportedTheme {
  const normalized = new Map<string, string>();
  for (const [rawPath, content] of Object.entries(files)) {
    const path = normalizePath(rawPath);
    if (path && !isMetadataFile(path)) normalized.set(path, content);
  }
  const jsonPaths = [...normalized.keys()].filter((path) => path.toLowerCase().endsWith('.json'));
  if (jsonPaths.length === 0) throw new Error('No JSON files were found.');

  const resolverCandidates = jsonPaths
    .filter((path) => path === 'resolver.json' || path.endsWith('/resolver.json'))
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));

  const resolverPath = resolverCandidates[0];
  if (resolverPath) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(normalized.get(resolverPath) as string);
    } catch {
      throw new Error(`"${resolverPath}" is not valid JSON.`);
    }
    if (!isRecord(parsed)) throw new Error(`"${resolverPath}" must contain a JSON object.`);
    if (isResolverObject(parsed)) {
      return importResolverDocument(parsed, dirname(resolverPath), normalized, catalog);
    }
    return importOverrideObject(parsed);
  }

  if (jsonPaths.length === 1) {
    return importThemeFromJson(normalized.get(jsonPaths[0] as string) as string, catalog);
  }

  for (const path of jsonPaths.sort()) {
    try {
      const parsed: unknown = JSON.parse(normalized.get(path) as string);
      if (isRecord(parsed) && isResolverObject(parsed)) {
        return importResolverDocument(parsed, dirname(path), normalized, catalog);
      }
    } catch {
      continue;
    }
  }

  throw new Error('No resolver.json was found in the selected files.');
}
