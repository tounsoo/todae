import { RECIPES_INDEX, SITE_GROUPS } from '../components/siteGroups';
import { localizePath, stripLocale, type Locale } from './i18n/config';
import { DICTIONARIES, localizedGroups } from './i18n/dictionaries';
import { getPageDescriptions } from './pageDescriptions';
import { getRecipeCatalog } from './recipesCatalog';

export type DocsSearchEntry = {
  href: string;
  title: string;
  section: string;
  description: string;
  keywords: string;
};

const cache = new Map<Locale, DocsSearchEntry[]>();

export function getSearchIndex(locale: Locale): DocsSearchEntry[] {
  const hit = cache.get(locale);
  if (hit) return hit;

  const dict = DICTIONARIES[locale];
  const descriptions = getPageDescriptions(locale);
  const englishDescriptions = locale === 'en' ? descriptions : getPageDescriptions('en');
  const recipesByHref = new Map(getRecipeCatalog(locale).map((item) => [item.href, item]));
  const englishLabelByHref = new Map<string, string>();
  for (const group of SITE_GROUPS) {
    for (const link of group.links) {
      englishLabelByHref.set(link[0], link[1]);
      if (link.length === 3) {
        for (const [childHref, childLabel] of link[2]) {
          englishLabelByHref.set(childHref, childLabel);
        }
      }
    }
  }

  const entries: DocsSearchEntry[] = [
    {
      href: localizePath(RECIPES_INDEX, locale),
      title: dict.recipesCatalog.allRecipes,
      section: dict.groups.recipes ?? 'Recipes',
      description: dict.recipesCatalog.description,
      keywords: `recipes catalog index patterns ${dict.recipesCatalog.title}`,
    },
  ];

  for (const group of localizedGroups(locale)) {
    for (const [href, label, children] of group.links) {
      const bare = stripLocale(href);
      const recipe = recipesByHref.get(href);
      const englishTitle = englishLabelByHref.get(bare) ?? label;
      const keywords = [
        englishTitle,
        bare.slice(1).replaceAll('/', ' '),
        ...(recipe ? [recipe.category, dict.recipesCatalog.categories[recipe.category], ...recipe.uses] : []),
      ].join(' ');
      entries.push({
        href,
        title: label,
        section: group.label,
        description:
          recipe?.description ??
          descriptions.get(bare) ??
          englishDescriptions.get(bare) ??
          (bare === '/playground' ? dict.playground.lead : ''),
        keywords,
      });
      for (const [childHref, childLabel] of children) {
        const childBare = stripLocale(childHref);
        const childEnglish = englishLabelByHref.get(childBare) ?? childLabel;
        entries.push({
          href: childHref,
          title: `${label}.${childLabel}`,
          section: group.label,
          description: descriptions.get(childBare) ?? englishDescriptions.get(childBare) ?? '',
          keywords: `${englishTitle} ${childEnglish} ${childBare.slice(1).replaceAll('/', ' ')}`,
        });
      }
    }
  }

  cache.set(locale, entries);
  return entries;
}
