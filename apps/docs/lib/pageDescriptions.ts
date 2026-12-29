import { join } from 'node:path';
import { loadPages } from './docs-mcp/mdx';
import type { Locale } from './i18n/config';
import { parseMdx } from './mdxAst';
import { ownDescription, pageSummary } from './pageSummary.mjs';

const LOCALE_DIRS: Record<Locale, string> = { en: '(en)', ko: 'ko' };
const cache = new Map<Locale, Map<string, string>>();

export function getPageDescriptions(locale: Locale): ReadonlyMap<string, string> {
  const hit = cache.get(locale);
  if (hit) return hit;

  const map = new Map<string, string>();
  for (const page of loadPages(join(process.cwd(), 'app', LOCALE_DIRS[locale]), { inlineExamples: false })) {
    const tree = parseMdx(page.markdown);
    const desc = ownDescription(tree) ?? pageSummary(tree)?.description ?? pageSummary(tree, Infinity)?.description ?? '';
    if (desc) map.set(`/${page.slug}`, desc);
  }

  cache.set(locale, map);
  return map;
}
