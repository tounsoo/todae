import { clearedInputs, parseScope, scopeFallbacks } from './scope.ts';
import { aliasGroups, consumeCssVar, type AliasGroup } from './serialize.ts';
import { block, entryTokens, fail, indent, type FlatToken, type ResolvedEntry } from './shared.ts';

function decls(tokens: FlatToken[]): string {
  return tokens.map((t) => `  ${t.cssVar}: ${t.cssValue};`).join('\n');
}

function overridableDecls(tokens: FlatToken[]): string {
  return tokens.map((t) => `  ${t.cssVar}: var(--_${t.cssVar.slice(2)}, ${t.cssValue});`).join('\n');
}

const LINEAR_SUPPORT = 'transition-timing-function: linear(0, 1)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const PLAIN_ENTER = 'var(--todae-motion-easing-enter)';
const PLAIN_ENTER_PATH = 'motion.easing.enter';
const SPRING_REDUCED = '--_todae--spring-reduced';

function springConditions(tokens: FlatToken[], write: (tokens: FlatToken[]) => string): { condition: string; lines: string[] }[] {
  const springs = tokens.filter((t) => t.fallbackCss !== undefined);
  if (springs.length === 0) return [];
  const as = (cssValue: (t: FlatToken) => string) => [write(springs.map((t) => ({ ...t, cssValue: cssValue(t) })))];
  return [
    { condition: `@supports not (${LINEAR_SUPPORT})`, lines: as((t) => t.fallbackCss!) },
    { condition: `@media ${REDUCED_MOTION}`, lines: as(() => PLAIN_ENTER) },
  ];
}

function springFallbacks(selector: string, tokens: FlatToken[], write: (tokens: FlatToken[]) => string): string[] {
  return springConditions(tokens, write).flatMap(({ condition, lines }) => block(condition, indent(block(selector, lines))));
}

function scopedSpringFallbacks(
  tokens: FlatToken[],
  write: (tokens: FlatToken[]) => string,
  fallback: (lines: string[]) => string[],
): string[] {
  return springConditions(tokens, write).flatMap(({ condition, lines }) => block(condition, indent(fallback(lines))));
}

function springSwitch(entries: ResolvedEntry[], selector: string): string[] {
  if (!entries.some((entry) => entryTokens(entry).some((t) => t.path === PLAIN_ENTER_PATH))) return [];
  return block(`@media ${REDUCED_MOTION}`, indent(block(selector, [`  ${SPRING_REDUCED}: ${PLAIN_ENTER};`])));
}

function inputDecls(tokens: FlatToken[]): string {
  return tokens.map((t) => `  --_${t.cssVar.slice(2)}: ${t.cssValue};`).join('\n');
}

function aliasDecls(tokens: FlatToken[], aliases: readonly AliasGroup[]): string {
  return tokens
    .map((token) => {
      const consume = consumeCssVar(token.path, aliases);
      if (!consume || consume === token.cssVar) return null;
      return `  ${consume}: var(${token.cssVar});`;
    })
    .filter((line): line is string => line !== null)
    .join('\n');
}

export type EmitCssOptions = {
  layer?: string;
  preamble?: string;
  aliases?: readonly AliasGroup[];
  inherited?: ReadonlySet<string>;
  scope?: string;
};

export function emitCss(entries: ResolvedEntry[], options: EmitCssOptions = {}): string {
  const aliases = options.aliases ?? aliasGroups(entries);
  const inherited = options.inherited ?? new Set<string>();
  const scope = options.scope === undefined ? undefined : parseScope(options.scope);
  // In a later layer, a bare :root default would beat an earlier layer's
  // other contexts on the root element itself.
  const layered = options.inherited !== undefined;
  // Inside `@scope (S)` a bare selector matches only below S, so each one is
  // also written on `:scope`. Scope proximity then lets a nested scope win.
  const at = (selector: string) => (scope ? `:scope${selector},\n${selector}` : selector);
  const fallbacks: string[] = [];
  const root: FlatToken[] = [];
  const rootAliases: FlatToken[] = [];
  const scopedBlocks: string[] = [];
  const attributes: string[] = [];
  const rescoped: FlatToken[] = [];
  const defaults: FlatToken[] = [];
  const aliasBlocks: string[] = [];
  for (const entry of entries) {
    if (entry.kind === 'set') {
      const own = entry.tokens.filter((token) => !inherited.has(token.path));
      if (attributes.length === 0) {
        root.push(...entry.tokens);
        rootAliases.push(...own);
      } else {
        rescoped.push(...entry.tokens);
        defaults.push(...own);
      }
      continue;
    }
    const { attribute, alias, colorScheme, inputs } = entry.extension;
    if (!attribute) fail(`modifier "${entry.name}" is missing an attribute`);
    if (inputs) {
      // The default context's tokens are re-declared everywhere, like a later
      // set, so they re-resolve under a ThemeProvider that overrides a core
      // value they read. Each context sets their override inputs, which inherit,
      // so the nearest provider's context wins.
      rescoped.push(...(entry.contexts.get(entry.defaultContext) ?? []));
      for (const [context, tokens] of entry.contexts) {
        const selector = at(`[${attribute}="${context}"]`);
        scopedBlocks.push(...block(selector, [inputDecls(tokens)]), ...springFallbacks(selector, tokens, inputDecls));
        if (!scope) continue;
        const where = { rootDefault: false, media: null };
        fallbacks.push(...scopeFallbacks(scope, attribute, context, [inputDecls(tokens)], where));
        fallbacks.push(...scopedSpringFallbacks(tokens, inputDecls, (lines) => scopeFallbacks(scope, attribute, context, lines, where)));
      }
      attributes.push(`[${attribute}]`);
      continue;
    }
    for (const [context, tokens] of entry.contexts) {
      const selector = `[${attribute}="${context}"]`;
      if (alias) {
        rescoped.push(...tokens);
        const own = tokens.filter((token) => !inherited.has(token.path));
        if (context === entry.defaultContext) defaults.push(...own);
        aliasBlocks.push(...block(at(selector), [aliasDecls(own, aliases)]));
        continue;
      }
      const rootDefault = entry.extension.root === true && context === entry.defaultContext;
      if (tokens.length === 0) continue;
      // Only a root without the attribute: a bare :root would tie with an
      // earlier context's selector on the root element and win by source order.
      const rootSelector = `:root:not([${attribute}])`;
      const lines = [decls(tokens), colorScheme ? `  color-scheme: ${context};` : ''];
      const contextSelector = rootDefault && !scope ? `${rootSelector},\n${selector}` : at(selector);
      scopedBlocks.push(...block(contextSelector, lines), ...springFallbacks(contextSelector, tokens, decls));
      // A color-scheme modifier also takes "system", which follows the
      // user's prefers-color-scheme in CSS, so no script picks it first.
      // Each context's system rule has its own media condition, so it never
      // competes with the other context's, whatever their order or layer.
      const media = context === 'dark' ? '(prefers-color-scheme: dark)' : 'not (prefers-color-scheme: dark)';
      if (colorScheme) scopedBlocks.push(...block(`@media ${media}`, indent(block(at(`[${attribute}="system"]`), lines))));
      if (scope) {
        const where = { rootDefault, media: colorScheme ? media : null };
        fallbacks.push(...scopeFallbacks(scope, attribute, context, lines, where));
        fallbacks.push(...scopedSpringFallbacks(tokens, decls, (lines) => scopeFallbacks(scope, attribute, context, lines, where)));
      }
    }
    if (!alias) attributes.push(`[${attribute}]`);
  }
  // The root element gets the re-declared sets too, so components work with no provider above them.
  // A scope's root selector carries the same :not()s as :root's, so on the
  // root element it matches an unscoped build's specificity and wins by proximity.
  const unset = attributes.map((attribute) => `:not(${attribute})`).join('');
  const rescopedRoot = scope ? [`:scope${unset}`, ...attributes.map(at)] : [layered ? `:root${unset}` : ':root', ...attributes];
  const blocks = [
    // A scope also clears the override inputs an outer ThemeProvider set, so
    // they don't reach its tokens; a provider on or inside it sets them again.
    ...block(scope ? ':scope' : ':root', [decls(root), aliasDecls(rootAliases, aliases), scope ? clearedInputs(rescoped) : '']),
    ...springFallbacks(scope ? ':scope' : ':root', root, decls),
    ...scopedBlocks,
    // Alias defaults keep a bare :scope's or :root's lower specificity, so an
    // alias attribute on that element itself still wins over them.
    ...(scope || layered
      ? [
          ...block(rescopedRoot.join(',\n'), [overridableDecls(rescoped)]),
          ...block([scope ? ':scope' : ':root', ...attributes.map(at)].join(',\n'), [aliasDecls(defaults, aliases)]),
        ]
      : block(rescopedRoot.join(',\n'), [overridableDecls(rescoped), aliasDecls(defaults, aliases)])),
    ...springFallbacks(rescopedRoot.join(',\n'), rescoped, overridableDecls),
    ...aliasBlocks,
    ...springSwitch(entries, rescopedRoot.join(',\n')),
  ];
  const body = scope ? [`@scope (${scope}) {\n${indent(blocks).join('\n\n')}\n}`, ...fallbacks] : blocks;
  return `${options.preamble ?? ''}@layer ${options.layer ?? 'todae.base'} {\n${body.join('\n\n')}\n}\n`;
}
