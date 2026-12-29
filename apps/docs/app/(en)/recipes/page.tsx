import { RecipesCatalog } from '../../../components/RecipesCatalog';
import { DICTIONARIES } from '../../../lib/i18n/dictionaries';
import { pageMetadata } from '../../../lib/i18n/metadata';
import { getRecipeCatalog } from '../../../lib/recipesCatalog';

export const metadata = pageMetadata({
  locale: 'en',
  slug: 'recipes',
  title: DICTIONARIES.en.recipesCatalog.title,
  description: DICTIONARIES.en.recipesCatalog.description,
});

export default function RecipesPage() {
  return <RecipesCatalog locale="en" items={getRecipeCatalog('en')} />;
}
