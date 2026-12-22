import { oklchToSrgb } from './contrast.ts';
import { aliasGroups, cssVarName } from './serialize.ts';
import {
  byCodePoint,
  entryTokens,
  fail,
  isFiniteNumber,
  isRecord,
  isRef,
  parseComponentPointer,
  pointerToPath,
  type EntryToken,
  type FlatToken,
  type ResolvedEntry,
} from './shared.ts';

/** sRGB color value in Figma's 0–1 RGBA channel representation. */
export type FigmaRgba = {
  r: number;
  g: number;
  b: number;
  a: number;
};

/** Reference from one Figma variable mode value to another Figma variable ID. */
export type FigmaVariableAlias = {
  type: 'VARIABLE_ALIAS';
  id: string;
};

/** Figma Variables resolved primitive value types emitted from Todae tokens. */
export type FigmaResolvedType = 'COLOR' | 'FLOAT' | 'STRING';

/** Value stored in a Figma variable's `valuesByMode` map. */
export type FigmaVariableValue = FigmaRgba | number | string | FigmaVariableAlias;

/** One Figma Variable Collection (e.g. `core`, `appearance`, `density`, `contract`, `buttonVariant`). */
export type FigmaVariableCollection = {
  id: string;
  name: string;
  defaultModeId: string;
  modes: Array<{ modeId: string; name: string }>;
  variableIds: string[];
};

/** One Figma Variable with mode values, scopes, description, and web CSS variable syntax. */
export type FigmaVariable = {
  id: string;
  name: string;
  variableCollectionId: string;
  resolvedType: FigmaResolvedType;
  valuesByMode: Record<string, FigmaVariableValue>;
  description: string;
  scopes: string[];
  codeSyntax: { WEB: string };
};

/** Token omitted from Figma Variables because Figma has no matching variable type. */
export type FigmaSkippedToken = {
  path: string;
  type: string;
  reason: string;
};

/** Deterministic Figma Variables JSON payload produced from a Todae DTCG resolver graph. */
export type FigmaVariablesExport = {
  version: 1;
  collections: FigmaVariableCollection[];
  variables: FigmaVariable[];
  skipped: FigmaSkippedToken[];
};

const CHANNEL_INDEX = { l: 0, c: 1, h: 2 } as const;
const REM_PX = 16;

const SKIP_REASONS: Readonly<Record<string, string>> = {
  shadow: 'Figma Variables does not support composite shadow values (use Effect Styles).',
  cubicBezier: 'Figma Variables does not support easing curve values.',
  linearEasing: 'Figma Variables does not support easing curve values.',
};

function round6(value: number): number {
  const rounded = Math.round(value * 1e6) / 1e6;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function figmaTypeOf(dtcgType: string): FigmaResolvedType | null {
  switch (dtcgType) {
    case 'color':
      return 'COLOR';
    case 'dimension':
    case 'number':
    case 'fontWeight':
    case 'duration':
      return 'FLOAT';
    case 'fontFamily':
    case 'textTransform':
      return 'STRING';
    default:
      return null;
  }
}

function isOpacityToken(path: string, dtcgType: string): boolean {
  if (dtcgType !== 'number') return false;
  return path.split('.').includes('opacity');
}

function isStrokeWidthSegment(segment: string): boolean {
  return (
    segment === 'border-width' ||
    segment.endsWith('-border-width') ||
    segment === 'ring-width' ||
    segment.endsWith('-ring-width') ||
    segment === 'stroke-width' ||
    segment.endsWith('-stroke-width') ||
    segment === 'thickness' ||
    segment.endsWith('-thickness')
  );
}

function scopesFor(path: string, dtcgType: string): string[] {
  const segments = path.split('.');
  switch (dtcgType) {
    case 'color':
      if (segments.includes('fg') || segments.includes('on-accent')) return ['TEXT_FILL', 'SHAPE_FILL'];
      if (segments.includes('bg')) return ['FRAME_FILL', 'SHAPE_FILL'];
      if (
        segments.includes('border') ||
        segments.includes('ring') ||
        segments.includes('rule') ||
        segments.includes('divider')
      ) {
        return ['STROKE_COLOR'];
      }
      return ['ALL_FILLS', 'STROKE_COLOR'];
    case 'dimension':
      if (segments.some((s) => s === 'radius' || s.endsWith('-radius'))) return ['CORNER_RADIUS'];
      if (
        segments[0] === 'space' ||
        segments.some(
          (s) =>
            s === 'gap' ||
            s.startsWith('gap-') ||
            s.endsWith('-gap') ||
            s === 'padding' ||
            s.startsWith('padding-') ||
            s.endsWith('-padding'),
        )
      ) {
        return ['GAP'];
      }
      if (path.startsWith('font.size.') || path.endsWith('.font.size') || segments.includes('font-size')) return ['FONT_SIZE'];
      if (path.startsWith('font.letter-spacing.') || segments.includes('letter-spacing')) return ['LETTER_SPACING'];
      if (segments.includes('line-height') || segments.includes('leading')) return ['LINE_HEIGHT'];
      if (
        path === 'border.width' ||
        segments.some(isStrokeWidthSegment) ||
        (segments.includes('ring') && segments.includes('width'))
      ) {
        return ['STROKE_FLOAT'];
      }
      return ['WIDTH_HEIGHT'];
    case 'fontWeight':
      return ['FONT_WEIGHT'];
    case 'fontFamily':
      return ['FONT_FAMILY'];
    case 'number':
      if (segments.includes('leading') || segments.includes('line-height')) return [];
      if (isOpacityToken(path, dtcgType)) return ['OPACITY'];
      return ['ALL_SCOPES'];
    default:
      return ['ALL_SCOPES'];
  }
}

function variableId(path: string): string {
  return `var:${path}`;
}

function variableName(path: string): string {
  return path.replaceAll('.', '/');
}

function collectionId(name: string): string {
  return `collection:${name}`;
}

function modeId(collection: string, mode: string): string {
  return `mode:${collection}:${mode}`;
}

function resolveNumber(path: string, view: Map<string, FlatToken>, stack: string[] = []): number {
  if (stack.includes(path)) fail(`figma: number "${path}" refers to itself through ${stack.join(' → ')}`);
  const token = view.get(path);
  if (!token) fail(`figma: token "${path}" does not exist`);
  if (isRef(token.value)) return resolveNumber(pointerToPath(token.value.$ref, `Token "${path}"`), view, [...stack, path]);
  if (!isFiniteNumber(token.value)) fail(`figma: token "${path}" must resolve to a finite number`);
  return token.value;
}

function resolveOklch(
  path: string,
  value: unknown,
  view: Map<string, FlatToken>,
  stack: string[] = [],
): { l: number; c: number; h: number; alpha: number } {
  if (stack.includes(path)) fail(`figma: color "${path}" refers to itself through ${stack.join(' → ')}`);
  if (isRef(value)) {
    const targetPath = pointerToPath(value.$ref, `Token "${path}"`);
    const target = view.get(targetPath);
    if (!target) fail(`figma: token "${targetPath}" referenced by "${path}" does not exist`);
    return resolveOklch(targetPath, target.value, view, [...stack, path]);
  }
  if (!isRecord(value) || value.colorSpace !== 'oklch' || !Array.isArray(value.components) || value.components.length !== 3) {
    fail(`figma: color "${path}" must be an OKLCH color object`);
  }
  const channels = value.components.map((component) => {
    if (isFiniteNumber(component)) return component;
    if (!isRef(component)) fail(`figma: color "${path}" component must be a finite number or $ref`);
    const ref = parseComponentPointer(component.$ref, `Token "${path}"`);
    const target = view.get(ref.path);
    if (!target) fail(`figma: color "${ref.path}" referenced by "${path}" does not exist`);
    const resolved = resolveOklch(ref.path, target.value, view, [...stack, path]);
    return [resolved.l, resolved.c, resolved.h][CHANNEL_INDEX[ref.channel]]!;
  });
  const alpha = isRef(value.alpha)
    ? resolveNumber(pointerToPath(value.alpha.$ref, `Token "${path}" alpha`), view, [...stack, path])
    : isFiniteNumber(value.alpha)
      ? value.alpha
      : 1;
  return { l: channels[0]!, c: channels[1]!, h: channels[2]!, alpha };
}

function convertLiteralValue(token: FlatToken, view: Map<string, FlatToken>): FigmaVariableValue {
  switch (token.type) {
    case 'color': {
      const oklch = resolveOklch(token.path, token.value, view);
      const [r, g, b] = oklchToSrgb(oklch);
      return {
        r: round6(clamp01(r)),
        g: round6(clamp01(g)),
        b: round6(clamp01(b)),
        a: round6(clamp01(oklch.alpha)),
      };
    }
    case 'dimension': {
      if (!isRecord(token.value) || !isFiniteNumber(token.value.value) || typeof token.value.unit !== 'string') {
        return fail(`figma: dimension "${token.path}" must have numeric value and unit`);
      }
      if (token.value.unit === 'px') return round6(token.value.value);
      if (token.value.unit === 'rem') return round6(token.value.value * REM_PX);
      return fail(`figma: unsupported dimension unit "${token.value.unit}" on "${token.path}"`);
    }
    case 'duration': {
      if (!isRecord(token.value) || !isFiniteNumber(token.value.value) || typeof token.value.unit !== 'string') {
        return fail(`figma: duration "${token.path}" must have numeric value and unit`);
      }
      if (token.value.unit === 'ms') return round6(token.value.value);
      if (token.value.unit === 's') return round6(token.value.value * 1000);
      return fail(`figma: unsupported duration unit "${token.value.unit}" on "${token.path}"`);
    }
    case 'number':
    case 'fontWeight': {
      if (!isFiniteNumber(token.value)) return fail(`figma: ${token.type} "${token.path}" must be a finite number`);
      if (isOpacityToken(token.path, token.type)) return round6(clamp01(token.value) * 100);
      return round6(token.value);
    }
    case 'fontFamily': {
      if (Array.isArray(token.value)) {
        const first = token.value.find((item): item is string => typeof item === 'string' && item.trim().length > 0);
        if (!first) return fail(`figma: fontFamily "${token.path}" must contain at least one font name`);
        return first.trim();
      }
      if (typeof token.value === 'string' && token.value.trim().length > 0) return token.value.trim();
      return fail(`figma: fontFamily "${token.path}" must be a non-empty string or string[]`);
    }
    case 'textTransform': {
      if (typeof token.value !== 'string') return fail(`figma: textTransform "${token.path}" must be a string`);
      return token.value;
    }
    default:
      return fail(`figma: unsupported token type "${token.type}" on "${token.path}"`);
  }
}

function buildDefaultView(entries: readonly ResolvedEntry[]): Map<string, FlatToken> {
  const view = new Map<string, FlatToken>();
  for (const entry of entries) {
    if (entry.kind === 'set') {
      for (const token of entry.tokens) view.set(token.path, token);
    } else if (entry.extension.alias) {
      for (const tokens of entry.contexts.values()) {
        for (const token of tokens) view.set(token.path, token);
      }
    } else {
      for (const token of entry.contexts.get(entry.defaultContext) ?? []) view.set(token.path, token);
    }
  }
  return view;
}

function unwindToken(
  token: FlatToken,
  view: Map<string, FlatToken>,
  originPath = token.path,
  stack: string[] = [],
): FlatToken {
  if (!isRef(token.value)) return { ...token, path: originPath };
  if (stack.includes(token.path)) fail(`figma: token "${token.path}" refers to itself through ${stack.join(' → ')}`);
  const targetPath = pointerToPath(token.value.$ref, `Token "${token.path}"`);
  const target = view.get(targetPath);
  if (!target) fail(`figma: token "${targetPath}" referenced by "${token.path}" does not exist`);
  return unwindToken(target, view, originPath, [...stack, token.path]);
}

function resolveModeValue(
  token: FlatToken,
  resolvedType: FigmaResolvedType,
  view: Map<string, FlatToken>,
  emittedTypes: ReadonlyMap<string, FigmaResolvedType>,
): FigmaVariableValue {
  if (isRef(token.value)) {
    const targetPath = pointerToPath(token.value.$ref, `Token "${token.path}"`);
    if (emittedTypes.get(targetPath) === resolvedType) {
      return { type: 'VARIABLE_ALIAS', id: variableId(targetPath) };
    }
    return convertLiteralValue(unwindToken(token, view), view);
  }
  return convertLiteralValue(token, view);
}

function allocateUniqueName(preferred: string, used: Set<string>, fallbackSuffix: string): string {
  if (!used.has(preferred)) {
    used.add(preferred);
    return preferred;
  }
  let candidate = `${preferred}-${fallbackSuffix}`;
  let index = 2;
  while (used.has(candidate)) {
    candidate = `${preferred}-${fallbackSuffix}-${index}`;
    index += 1;
  }
  used.add(candidate);
  return candidate;
}

/**
 * Exports a resolved Todae or company DTCG resolver graph into deterministic
 * Figma Variables JSON with collections, modes, variable aliases, scopes, and
 * web `var(--todae-…)` code syntax.
 */
export function exportFigmaVariables(
  entries: readonly ResolvedEntry[],
  descriptions?: ReadonlyMap<string, string>,
): FigmaVariablesExport {
  const skippedByPath = new Map<string, FigmaSkippedToken>();
  const emittedTypes = new Map<string, FigmaResolvedType>();
  const fallbackDescriptions = new Map<string, string>();

  const noteSkipped = (token: FlatToken): void => {
    if (skippedByPath.has(token.path)) return;
    skippedByPath.set(token.path, {
      path: token.path,
      type: token.type,
      reason: SKIP_REASONS[token.type] ?? `Figma Variables does not support "${token.type}" tokens.`,
    });
  };

  for (const entry of entries) {
    for (const token of entryTokens(entry)) {
      if (token.description && !fallbackDescriptions.has(token.path)) {
        fallbackDescriptions.set(token.path, token.description);
      }
      const resolvedType = figmaTypeOf(token.type);
      if (resolvedType === null) {
        noteSkipped(token);
      } else {
        emittedTypes.set(token.path, resolvedType);
      }
    }
  }

  const descriptionOf = (path: string): string => descriptions?.get(path) ?? fallbackDescriptions.get(path) ?? '';

  const setTokensByLayer = new Map<string, Map<string, EntryToken>>();
  const layerOrder: string[] = [];
  const modifierEntries: Array<Extract<ResolvedEntry, { kind: 'modifier' }>> = [];
  const modifierNames = new Set<string>();

  const ensureLayer = (layer: string): Map<string, EntryToken> => {
    let map = setTokensByLayer.get(layer);
    if (!map) {
      map = new Map();
      setTokensByLayer.set(layer, map);
      layerOrder.push(layer);
    }
    return map;
  };

  for (const entry of entries) {
    if (entry.kind === 'set') {
      const bucket = ensureLayer(entry.extension.layer);
      for (const token of entry.tokens) {
        if (figmaTypeOf(token.type) !== null) bucket.set(token.path, token);
      }
    } else if (entry.extension.alias) {
      const bucket = ensureLayer(entry.extension.layer);
      for (const tokens of entry.contexts.values()) {
        for (const token of tokens) {
          if (figmaTypeOf(token.type) !== null) bucket.set(token.path, token);
        }
      }
      modifierEntries.push(entry);
      modifierNames.add(entry.name);
    } else {
      modifierEntries.push(entry);
      modifierNames.add(entry.name);
    }
  }

  const defaultView = buildDefaultView(entries);
  const collections: FigmaVariableCollection[] = [];
  const variables: FigmaVariable[] = [];
  const emittedVarIds = new Set<string>();
  const usedCollectionNames = new Set<string>(modifierNames);

  const pushCollection = (
    name: string,
    defaultMode: string,
    modes: Array<{ modeId: string; name: string }>,
    colVars: FigmaVariable[],
  ): void => {
    if (colVars.length === 0) return;
    collections.push({
      id: collectionId(name),
      name,
      defaultModeId: defaultMode,
      modes,
      variableIds: colVars.map((v) => v.id),
    });
    variables.push(...colVars);
  };

  const emitSingleModeCollection = (layer: string, tokensMap: Map<string, EntryToken>): void => {
    const name = allocateUniqueName(layer, usedCollectionNames, 'base');
    const colId = collectionId(name);
    const defaultMode = modeId(name, 'default');
    const colVars: FigmaVariable[] = [];

    for (const path of [...tokensMap.keys()].sort(byCodePoint)) {
      const token = tokensMap.get(path)!;
      const resolvedType = figmaTypeOf(token.type);
      if (!resolvedType) continue;
      const id = variableId(path);
      emittedVarIds.add(id);
      colVars.push({
        id,
        name: variableName(path),
        variableCollectionId: colId,
        resolvedType,
        valuesByMode: {
          [defaultMode]: resolveModeValue(token, resolvedType, defaultView, emittedTypes),
        },
        description: descriptionOf(path),
        scopes: scopesFor(path, token.type),
        codeSyntax: { WEB: `var(${cssVarName(path)})` },
      });
    }

    pushCollection(name, defaultMode, [{ modeId: defaultMode, name: 'default' }], colVars);
  };

  const emitModifierCollection = (entry: Extract<ResolvedEntry, { kind: 'modifier' }>): void => {
    const name = entry.name;
    const colId = collectionId(name);
    const contextNames = [...entry.contexts.keys()];
    const modes = contextNames.map((context) => ({ modeId: modeId(name, context), name: context }));
    const byPath = new Map<string, { type: string; resolvedType: FigmaResolvedType; tokensByContext: Map<string, EntryToken> }>();

    for (const [context, tokens] of entry.contexts) {
      for (const token of tokens) {
        const resolvedType = figmaTypeOf(token.type);
        if (!resolvedType) continue;
        let bucket = byPath.get(token.path);
        if (!bucket) {
          bucket = { type: token.type, resolvedType, tokensByContext: new Map() };
          byPath.set(token.path, bucket);
        }
        bucket.tokensByContext.set(context, token);
      }
    }

    const viewsByContext = new Map<string, Map<string, FlatToken>>();
    for (const [context, tokens] of entry.contexts) {
      const view = new Map(defaultView);
      for (const token of tokens) view.set(token.path, token);
      viewsByContext.set(context, view);
    }

    const colVars: FigmaVariable[] = [];
    for (const path of [...byPath.keys()].sort(byCodePoint)) {
      const { type, resolvedType, tokensByContext } = byPath.get(path)!;
      const valuesByMode: Record<string, FigmaVariableValue> = {};
      for (const context of contextNames) {
        const token = tokensByContext.get(context);
        if (!token) continue;
        valuesByMode[modeId(name, context)] = resolveModeValue(token, resolvedType, viewsByContext.get(context)!, emittedTypes);
      }
      const id = variableId(path);
      emittedVarIds.add(id);
      colVars.push({
        id,
        name: variableName(path),
        variableCollectionId: colId,
        resolvedType,
        valuesByMode,
        description: descriptionOf(path),
        scopes: scopesFor(path, type),
        codeSyntax: { WEB: `var(${cssVarName(path)})` },
      });
    }

    pushCollection(name, modeId(name, entry.defaultContext), modes, colVars);
  };

  const emitAliasModifierCollection = (entry: Extract<ResolvedEntry, { kind: 'modifier' }>): void => {
    const groups = aliasGroups([entry]);
    if (groups.length === 0) return;
    const name = entry.name;
    const colId = collectionId(name);
    const contextNames = [...entry.contexts.keys()];
    const modes = contextNames.map((context) => ({ modeId: modeId(name, context), name: context }));

    const slots = new Map<
      string,
      { consumePath: string; type: string; resolvedType: FigmaResolvedType; mismatched: boolean; byContext: Map<string, string> }
    >();

    for (const { root } of groups) {
      for (const [context, tokens] of entry.contexts) {
        const prefix = `${root}.${context}.`;
        for (const token of tokens) {
          if (!token.path.startsWith(prefix)) continue;
          const resolvedType = figmaTypeOf(token.type);
          if (!resolvedType) continue;
          const consumePath = `${root}.${token.path.slice(prefix.length)}`;
          let slot = slots.get(consumePath);
          if (!slot) {
            slot = { consumePath, type: token.type, resolvedType, mismatched: false, byContext: new Map() };
            slots.set(consumePath, slot);
          } else if (slot.resolvedType !== resolvedType) {
            slot.mismatched = true;
          }
          slot.byContext.set(context, token.path);
        }
      }
    }

    const colVars: FigmaVariable[] = [];
    for (const consumePath of [...slots.keys()].sort(byCodePoint)) {
      const slot = slots.get(consumePath)!;
      if (slot.mismatched || slot.byContext.size !== contextNames.length) continue;
      const id = variableId(consumePath);
      if (emittedVarIds.has(id)) continue;
      emittedVarIds.add(id);

      const valuesByMode: Record<string, FigmaVariableValue> = {};
      for (const context of contextNames) {
        valuesByMode[modeId(name, context)] = {
          type: 'VARIABLE_ALIAS',
          id: variableId(slot.byContext.get(context)!),
        };
      }
      colVars.push({
        id,
        name: variableName(consumePath),
        variableCollectionId: colId,
        resolvedType: slot.resolvedType,
        valuesByMode,
        description: descriptionOf(slot.byContext.get(entry.defaultContext) ?? consumePath),
        scopes: scopesFor(consumePath, slot.type),
        codeSyntax: { WEB: `var(${cssVarName(consumePath)})` },
      });
    }

    pushCollection(name, modeId(name, entry.defaultContext), modes, colVars);
  };

  const emittedLayers = new Set<string>();
  const emittedModifiers = new Set<string>();

  for (const entry of entries) {
    if (entry.kind === 'set') {
      const layer = entry.extension.layer;
      if (!emittedLayers.has(layer)) {
        emittedLayers.add(layer);
        emitSingleModeCollection(layer, setTokensByLayer.get(layer)!);
      }
    } else if (!entry.extension.alias) {
      if (!emittedModifiers.has(entry.name)) {
        emittedModifiers.add(entry.name);
        emitModifierCollection(entry);
      }
    }
  }

  for (const layer of layerOrder) {
    if (!emittedLayers.has(layer)) {
      emittedLayers.add(layer);
      emitSingleModeCollection(layer, setTokensByLayer.get(layer)!);
    }
  }

  for (const entry of modifierEntries) {
    if (entry.extension.alias && !emittedModifiers.has(entry.name)) {
      emittedModifiers.add(entry.name);
      emitAliasModifierCollection(entry);
    }
  }

  return {
    version: 1,
    collections,
    variables,
    skipped: [...skippedByPath.values()].sort((a, b) => byCodePoint(a.path, b.path)),
  };
}

export function emitFigmaVariables(
  entries: readonly ResolvedEntry[],
  descriptions?: ReadonlyMap<string, string>,
): string {
  return `${JSON.stringify(exportFigmaVariables(entries, descriptions), null, 2)}\n`;
}
