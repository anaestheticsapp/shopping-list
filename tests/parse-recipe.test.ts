import { describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compileRecipesDir, parseRecipeMarkdown } from '../libs/parse-recipe';

describe('parseRecipeMarkdown', () => {
  it('parses valid YAML frontmatter and renders markdown body to HTML', () => {
    const raw = `---
title: Pasta Pomodoro
shopping:
  - Pasta
  - Canned tomatoes
  - Garlic
  - Olive oil
---

## Ingredients
- 400 g pasta
- 1 can crushed tomatoes

## Steps
1. Boil water and cook **pasta**.
2. Simmer sauce for 15 minutes.
`;

    const recipe = parseRecipeMarkdown('pasta-pomodoro', raw);
    expect(recipe.slug).toBe('pasta-pomodoro');
    expect(recipe.title).toBe('Pasta Pomodoro');
    expect(recipe.shopping).toEqual(['Pasta', 'Canned tomatoes', 'Garlic', 'Olive oil']);
    expect(recipe.bodyHtml).toContain('<h2>Ingredients</h2>');
    expect(recipe.bodyHtml).toContain('<strong>pasta</strong>');
    expect(recipe.bodyHtml).toContain('<ol>');
  });

  it('cleans whitespace and removes case-insensitive duplicates inside frontmatter shopping list', () => {
    const raw = `---
title: Omelette
shopping:
  - "  Eggs  "
  - Butter
  - eggs
  - "   "
  - "Spring   onions"
---

Whisk and cook.
`;

    const recipe = parseRecipeMarkdown('omelette', raw);
    expect(recipe.shopping).toEqual(['Eggs', 'Butter', 'Spring onions']);
  });

  it('throws clear validation errors on missing or invalid frontmatter', () => {
    expect(() => parseRecipeMarkdown('no-fm', '# Just markdown')).toThrow(/frontmatter/i);
    expect(() =>
      parseRecipeMarkdown(
        'no-title',
        `---
shopping:
  - Milk
---
Body`,
      ),
    ).toThrow(/title/i);
    expect(() =>
      parseRecipeMarkdown(
        'bad-shopping',
        `---
title: Broken
shopping: Milk
---
Body`,
      ),
    ).toThrow(/shopping/i);
  });

  it('strips scripts, event handlers, iframes, and javascript: links from rendered HTML', () => {
    const raw = `---
title: Safe Soup
shopping:
  - Carrots
---

## Notes
<script>alert('xss')</script>
<style>body { display: none; }</style>
<iframe src="https://evil.example"></iframe>
<img src="x" onerror="alert(1)" alt="soup" />
<a href="javascript:alert(1)">Bad link</a>
<a href="https://example.com/recipe">Good link</a>
`;

    const recipe = parseRecipeMarkdown('safe-soup', raw);
    expect(recipe.bodyHtml).not.toContain('<script');
    expect(recipe.bodyHtml).not.toContain('alert(');
    expect(recipe.bodyHtml).not.toContain('<style');
    expect(recipe.bodyHtml).not.toContain('<iframe');
    expect(recipe.bodyHtml).not.toContain('onerror');
    expect(recipe.bodyHtml).not.toContain('javascript:');
    expect(recipe.bodyHtml).toContain('href="https://example.com/recipe"');
    expect(recipe.bodyHtml).toContain('rel="noopener noreferrer"');
  });
});

describe('compileRecipesDir', () => {
  it('compiles all .md files sorted alphabetically by title and ignores non-markdown files', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'recipes-test-'));
    try {
      writeFileSync(
        join(dir, 'z-curry.md'),
        `---\ntitle: Chickpea Curry\nshopping:\n  - Chickpeas\n---\nCook curry.\n`,
      );
      writeFileSync(
        join(dir, 'a-avocado.md'),
        `---\ntitle: Avocado Toast\nshopping:\n  - Avocado\n  - Bread\n---\nToast bread.\n`,
      );
      writeFileSync(join(dir, 'notes.txt'), 'ignore me');

      const recipes = await compileRecipesDir(dir);
      expect(recipes.map((r) => [r.slug, r.title])).toEqual([
        ['a-avocado', 'Avocado Toast'],
        ['z-curry', 'Chickpea Curry'],
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
