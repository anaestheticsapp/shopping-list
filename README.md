# Shopping List & Cooking App

An offline-first, dark-mode-only Android PWA built with **Lit 3**, **TypeScript**, and **Bun** (no Rollup), persisted in `localStorage` and deployed statically to **GitHub Pages**.

## Features

- **Now / Later / Done sections:** Tick items off into **Done** (crossed out at the bottom); unticking restores them to their previous group (**Now** or **Later**). Clear all finished items with **Delete all done**.
- **Duplicate prevention:** Case-insensitive plain-name matching (no units). Re-adding a **Later** item promotes it to **Now**; re-adding a **Now** or **Done** item skips it with a subtle toast.
- **Inline edit & single delete:** Rename or remove individual items anytime.
- **Touch drag-and-drop:** Reorder items within and between **Now ↔ Later** via each item's drag handle without breaking native mobile scrolling. Dropping into **Done** is blocked.
- **Cooking section:** Markdown recipes in `recipes/*.md` are compiled and HTML-sanitized at build time, with unchecked-by-default shopping checkboxes, live **In Now / In Later / Done** badges, **Add all**, and **Add selected**.
- **Offline Android PWA:** Content-hashed JS/CSS, custom shopping icons, dark Web App Manifest, and a versioned Service Worker with an in-app reload banner whenever new recipes are deployed.

## Commands

```bash
# Install dependencies
bun install

# Local dev server with auto-rebuild on src/ and recipes/ changes
bun run dev

# Preview production dist/ build locally (supports --base=/<repo> for subpath testing)
bun run preview

# Build production static bundle into dist/
bun run build

# Run unit & build tests
bun test

# Type-check TypeScript
bun run typecheck
```

## Adding Recipes

Add a `.md` file inside `recipes/` with YAML frontmatter defining `title` and a `shopping` list of plain item names (no units — keep measurements in the markdown body below):

```markdown
---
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
- 3 cloves garlic
- 3 tbsp olive oil

## Steps
1. Cook pasta in salted water until al dente.
2. Sauté sliced garlic in olive oil, add tomatoes, and simmer 15 minutes.
```

Push to `main` and GitHub Actions will validate the frontmatter, run tests, rebuild `dist/`, and deploy to GitHub Pages. Next time you open the app online on your phone, tap **Reload** on the update banner to cache the new recipes offline.

## GitHub Pages Setup

1. Push this repository to GitHub (default branch `main`).
2. Open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. The workflow in `.github/workflows/deploy.yml` runs on every push to `main` (and can also be triggered manually via **Actions → Deploy to GitHub Pages → Run workflow**).
