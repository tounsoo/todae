import { allPages } from './docs-mcp/catalog';
import { exportsIn } from './docs-mcp/recipes';
import { localizePath, type Locale } from './i18n/config';
import { DICTIONARIES } from './i18n/dictionaries';
import { getPageDescriptions } from './pageDescriptions';

export type RecipeCategory = 'layouts' | 'forms' | 'data' | 'scheduling' | 'ai';

export const RECIPE_CATEGORIES: Record<string, RecipeCategory> = {
  'ai-workspace': 'ai',
  'app-shell': 'layouts',
  'avatar-group': 'data',
  'chat-composer-mentions': 'ai',
  'citations': 'ai',
  'combobox': 'forms',
  'command-palette': 'layouts',
  'data-table': 'data',
  'date-range-presets': 'forms',
  'date-time-picker': 'forms',
  'diff-review': 'data',
  'event-calendar': 'scheduling',
  'file-explorer': 'layouts',
  'file-upload': 'forms',
  'filter-bar': 'data',
  'inline-edit': 'forms',
  'kanban': 'data',
  'master-detail': 'layouts',
  'message-actions': 'ai',
  'message-parts': 'ai',
  'notification-center': 'layouts',
  'product-tour': 'layouts',
  'reasoning': 'ai',
  'reorder': 'data',
  'scheduler': 'scheduling',
  'sign-in': 'forms',
  'suggestions': 'ai',
  'tool-call': 'ai',
  'virtualization': 'data',
  'wizard': 'forms',
  'workspace-settings': 'forms',
};

export type RecipeCatalogItem = {
  slug: string;
  href: string;
  title: string;
  description: string;
  category: RecipeCategory;
  uses: string[];
};

const PREFIX = 'recipes/';
const cache = new Map<Locale, RecipeCatalogItem[]>();

function normalizeExportName(symbol: string): string {
  const dot = symbol.indexOf('.');
  return dot > 0 ? symbol.slice(0, dot) : symbol;
}

export function getRecipeCatalog(locale: Locale): RecipeCatalogItem[] {
  const hit = cache.get(locale);
  if (hit) return hit;

  const dict = DICTIONARIES[locale];
  const descriptions = getPageDescriptions(locale);
  const englishDescriptions = locale === 'en' ? descriptions : getPageDescriptions('en');
  const rows = allPages()
    .filter((page) => page.slug.startsWith(PREFIX) && !page.slug.slice(PREFIX.length).includes('/'))
    .map((page) => {
      const slug = page.slug.slice(PREFIX.length);
      const englishHref = `/recipes/${slug}` as keyof typeof dict.links;
      const uses = [...new Set(exportsIn(page.code).map(normalizeExportName))].sort((a, b) =>
        a.localeCompare(b, 'en', { sensitivity: 'base' }),
      );
      return {
        slug,
        href: localizePath(`/recipes/${slug}`, locale),
        title: dict.links[englishHref] ?? page.title,
        description: descriptions.get(`/${page.slug}`) ?? englishDescriptions.get(`/${page.slug}`) ?? page.description ?? '',
        category: RECIPE_CATEGORIES[slug] ?? 'layouts',
        uses,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }));

  cache.set(locale, rows);
  return rows;
}
