import { describe, expect, it } from 'bun:test';
import { filterRecipes, getRecipeItemStatus } from '../src/components/recipe-helpers';
import type { Recipe, ShoppingItem } from '../src/state/types';

const recipes: Recipe[] = [
  {
    slug: 'pasta-pomodoro',
    title: 'Pasta Pomodoro',
    shopping: ['Pasta', 'Canned tomatoes', 'Garlic'],
    bodyHtml: '<p>Cook pasta.</p>',
  },
  {
    slug: 'avocado-toast',
    title: 'Avocado Toast',
    shopping: ['Avocado', 'Sourdough'],
    bodyHtml: '<p>Toast bread.</p>',
  },
];

describe('filterRecipes', () => {
  it('returns all recipes when query is blank', () => {
    expect(filterRecipes(recipes, '   ')).toHaveLength(2);
  });

  it('matches by recipe title or shopping ingredient case-insensitively', () => {
    expect(filterRecipes(recipes, 'pomodoro').map((r) => r.slug)).toEqual(['pasta-pomodoro']);
    expect(filterRecipes(recipes, 'GARLIC').map((r) => r.slug)).toEqual(['pasta-pomodoro']);
    expect(filterRecipes(recipes, 'sourdough').map((r) => r.slug)).toEqual(['avocado-toast']);
    expect(filterRecipes(recipes, 'chocolate')).toEqual([]);
  });
});

describe('getRecipeItemStatus', () => {
  const items: ShoppingItem[] = [
    { id: '1', name: 'Pasta', group: 'now', order: 0 },
    { id: '2', name: 'Garlic', group: 'later', order: 0 },
    { id: '3', name: 'Olive oil', group: 'done', previousGroup: 'now', order: 0 },
  ];

  it('returns matching shopping group case-insensitively or null when absent', () => {
    expect(getRecipeItemStatus('pasta', items)).toBe('now');
    expect(getRecipeItemStatus('  GARLIC ', items)).toBe('later');
    expect(getRecipeItemStatus('olive   oil', items)).toBe('done');
    expect(getRecipeItemStatus('Fresh basil', items)).toBeNull();
  });
});
