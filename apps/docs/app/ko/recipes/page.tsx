import { RecipesCatalog } from '../../../components/RecipesCatalog';
import { DICTIONARIES } from '../../../lib/i18n/dictionaries';
import { pageMetadata } from '../../../lib/i18n/metadata';
import { getRecipeCatalog } from '../../../lib/recipesCatalog';

export const metadata = pageMetadata({
  locale: 'ko',
  slug: 'recipes',
  title: DICTIONARIES.ko.recipesCatalog.title,
  description: DICTIONARIES.ko.recipesCatalog.description,
});

export default function KoreanRecipesPage() {
  return <RecipesCatalog locale="ko" items={getRecipeCatalog('ko')} />;
}
