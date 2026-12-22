import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { formatTokenApiSnapshot, tokenApiSnapshot } from './api.ts';
import { validateContrast } from './contrast.ts';
import { emitCss } from './emit-css.ts';
import { emitFigmaVariables } from './emit-figma.ts';
import { emitTailwindTheme } from './emit-tailwind.ts';
import { checkGraph } from './graph.ts';
import { atomicWrite } from './io.ts';
import { loadResolver, mergeEntries, resolveEntries } from './resolver.ts';
import { validateEntries } from './rules.ts';
import { parseScope } from './scope.ts';
import { aliasGroups, emitCatalog, emitOverrideKeys, settleDescriptions } from './serialize.ts';
import {
  COMPANY_LAYER,
  COMPANY_PREAMBLE,
  OVERRIDE_TYPES_HEADER,
  entryTokens,
  fail,
  publicType,
  type EntryToken,
  type SlotRules,
} from './shared.ts';

export type BuildTokensResult = {
  css: string;
  json: string;
  /** `tokens/api.json`: one entry per public path and its type. */
  api: string;
  overrideKeys: string;
  tokens: EntryToken[];
  /** The contract layer's slot rules, where components declare their own state words. */
  slots: SlotRules;
};

export async function buildTokensGraph(tokensRoot: string): Promise<BuildTokensResult> {
  const entries = await resolveEntries(tokensRoot);
  const all = settleDescriptions(checkGraph(entries));
  validateContrast(entries);
  const pairs = entries.flatMap((entry) => entry.extension.contrast ?? []);
  return {
    css: emitCss(entries),
    json: emitCatalog(all),
    api: formatTokenApiSnapshot(tokenApiSnapshot(all)),
    overrideKeys: emitOverrideKeys(all, pairs),
    tokens: all,
    slots: Object.assign({}, ...entries.filter((entry) => entry.extension.layer === 'contract').map((entry) => entry.extension.slots ?? {})),
  };
}

/** Walks up from this file to the package that ships Todae's `tokens/resolver.json`. */
export function todaeTokensRoot(from = import.meta.dirname): string {
  for (let dir = from; ; dir = dirname(dir)) {
    if (existsSync(join(dir, 'tokens', 'resolver.json')) && existsSync(join(dir, 'package.json'))) {
      return join(dir, 'tokens');
    }
    if (dirname(dir) === dir) fail(`Could not find Todae's tokens/resolver.json above ${from}`);
  }
}

export type CompanyTokensResult = {
  /** CSS for the company's tokens only, in a cascade layer after Todae's. */
  css: string;
  /** Catalog of Todae's and the company's tokens together. */
  json: string;
  /** Public token API snapshot: one entry per path and its DTCG type. */
  api: string;
  /** Tailwind CSS v4 `@theme inline` block, present when `tailwind: true` is passed. */
  tailwind?: string;
  /** Figma Variables JSON export with collections, modes, and aliases, present when `figma: true` is passed. */
  figma?: string;
  /** `THEME_OVERRIDE_TYPES` for the company's tokens, for ThemeProvider `overrideTypes`. */
  overrideTypes: string;
  tokens: EntryToken[];
};

/**
 * Builds a company token package layered on Todae's: `resolver` is the
 * company's resolver.json, `base` Todae's tokens directory. Without `scope`
 * the CSS holds the company's tokens for the whole page; with it, Todae's and
 * the company's tokens for the elements `scope` matches, so several themes can
 * share a page.
 */
export async function buildCompanyTokens(options: {
  resolver: string;
  base?: string;
  scope?: string;
  tailwind?: boolean;
  figma?: boolean;
}): Promise<CompanyTokensResult> {
  if (options.scope !== undefined) parseScope(options.scope);
  const upstream = await resolveEntries(options.base ?? todaeTokensRoot());
  const extra = await loadResolver(options.resolver, upstream);
  const { merged, company, inherited } = mergeEntries(upstream, extra);
  validateEntries(merged);
  const upstreamTokens = upstream.flatMap(entryTokens);
  const own = company.flatMap(entryTokens);
  const all = settleDescriptions(checkGraph(merged), [own, upstreamTokens]);
  validateContrast(merged, new Set(upstreamTokens));
  const { scope } = options;
  const css = scope !== undefined
    ? emitCss(merged, { layer: COMPANY_LAYER, preamble: COMPANY_PREAMBLE, scope })
    : emitCss(company, { layer: COMPANY_LAYER, preamble: COMPANY_PREAMBLE, aliases: aliasGroups(merged), inherited });
  const ownPaths = new Set(own.map((token) => token.path));
  const upstreamPaths = new Set(upstreamTokens.map((token) => token.path));
  const companyThemePaths = new Set(
    company
      .filter((entry) => !entry.extension.alias && entry.extension.layer !== 'motion')
      .flatMap(entryTokens)
      .map((token) => token.path)
      .filter((path) => !upstreamPaths.has(path)),
  );
  const types = new Map<string, string>();
  const descriptions = new Map<string, string>();
  for (const token of all) {
    if (token.description && !descriptions.has(token.path)) descriptions.set(token.path, token.description);
    if (!ownPaths.has(token.path)) continue;
    // A curve that is a spring in one context is a cubicBezier key, as in Todae's own types.
    types.set(token.path, publicType(types.get(token.path), token.type) ?? token.type);
  }
  const overrideTypes = [
    OVERRIDE_TYPES_HEADER,
    '',
    'export const THEME_OVERRIDE_TYPES = {',
    ...[...types].map(([path, type]) => `  '${path}': '${type}',`),
    '} as const;',
    '',
  ].join('\n');
  return {
    css,
    json: emitCatalog(all),
    api: formatTokenApiSnapshot(tokenApiSnapshot(all)),
    ...(options.tailwind ? { tailwind: emitTailwindTheme(all, companyThemePaths) } : {}),
    ...(options.figma ? { figma: emitFigmaVariables(merged, descriptions) } : {}),
    overrideTypes,
    tokens: all,
  };
}

export async function buildTokens(options: { check?: boolean; root?: string } = {}): Promise<BuildTokensResult> {
  const pkgRoot = options.root ?? join(import.meta.dirname, '../..');
  const tokensRoot = join(pkgRoot, 'tokens');
  const result = await buildTokensGraph(tokensRoot);
  const cssFile = join(pkgRoot, 'src/styles/tokens.generated.css');
  const jsonFile = join(tokensRoot, 'tokens.generated.json');
  const apiFile = join(tokensRoot, 'api.json');
  const keysFile = join(pkgRoot, 'src/providers/themeOverrideKeys.generated.ts');
  const outputs: [string, string][] = [
    [cssFile, result.css],
    [jsonFile, result.json],
    [apiFile, result.api],
    [keysFile, result.overrideKeys],
  ];
  if (options.check) {
    const missing: string[] = [];
    const drifted: string[] = [];
    for (const [file, contents] of outputs) {
      let current: string;
      try {
        current = await readFile(file, 'utf8');
      } catch {
        missing.push(relative(pkgRoot, file));
        continue;
      }
      if (current !== contents) drifted.push(relative(pkgRoot, file));
    }
    if (missing.length > 0) {
      fail(`tokens:check failed: generated files are missing (${missing.join(', ')}). Run pnpm tokens and commit the result.`);
    }
    if (drifted.length > 0) {
      fail(`tokens:check failed: generated tokens drifted (${drifted.join(', ')}). Run pnpm tokens and commit the result.`);
    }
    return result;
  }
  for (const [file, contents] of outputs) await atomicWrite(file, contents);
  process.stdout.write(`Wrote ${outputs.map(([file]) => relative(pkgRoot, file)).join(', ')} (${result.tokens.length} tokens)\n`);
  return result;
}
