import { normalizeItemKey } from '../state/normalize';
import type { ItemGroup, Recipe, ShoppingItem } from '../state/types';

export function filterRecipes(recipes: readonly Recipe[], query: string): Recipe[] {
  const normalized = normalizeItemKey(query);
  if (!normalized) return [...recipes];

  return recipes.filter((recipe) => {
    if (recipe.title.toLowerCase().includes(normalized)) return true;
    return recipe.shopping.some((item) => item.toLowerCase().includes(normalized));
  });
}

export function getRecipeItemStatus(
  itemName: string,
  items: readonly ShoppingItem[],
): ItemGroup | null {
  const key = normalizeItemKey(itemName);
  if (!key) return null;
  const match = items.find((entry) => normalizeItemKey(entry.name) === key);
  return match ? match.group : null;
}
