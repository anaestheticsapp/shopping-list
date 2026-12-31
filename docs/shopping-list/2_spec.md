# Spec: Shopping List & Cooking App — V1

## Objective

Build a fast, personal, offline-capable, **dark-mode-only** shopping list and recipe web app using **Lit** web components, bundled with **Bun** (no Rollup), persisted in `localStorage`, branded with a **shopping icon**, and hosted statically on **GitHub Pages**.

- **Primary user:** You — using the app one-handed on a phone at the grocery store (installable as a PWA) and authoring recipe `.md` files on desktop by committing and pushing to GitHub.
- **Core problem solved:** Grocery trips often happen with poor reception, and meal planning lives separately from the shopping list. Bundling markdown recipes directly into an offline static app lets you pick ingredients straight from your recipes without duplicates or backend complexity.

### Functional Requirements

#### 1. Shopping List Categories & Item Lifecycle
Three sections in fixed visual order:
1. **Now** (default group for newly added items)
2. **Later** (non-urgent items needed eventually, not necessarily this trip)
3. **Done** (crossed-out bought items, always grouped at the bottom)

Item operations:
- **Add manually:** Single input at the top adds a plain item name to **Now** (trimmed, internal whitespace collapsed; empty input ignored).
- **Check / Uncheck:**
  - Ticking a **Now** or **Later** item crosses it out, records `previousGroup`, and moves it to **Done**.
  - Unticking a **Done** item restores it to `previousGroup` (falls back to `now` if absent).
- **Edit item:** Edit an item's name inline (active or done). Renaming enforces the same case-insensitive uniqueness rule against other items and rejects blank names.
- **Delete single item:** Remove any individual item directly without crossing it out first.
- **Delete all done:** Dedicated button clears every item in **Done** at once (hidden or disabled when **Done** is empty).

#### 2. Duplicate Prevention Rules (Case-Insensitive Plain Names)
Items are plain names with **no units/quantities** (e.g. `Milk`, `Eggs`). Normalization is `name.trim().replace(/\s+/g, ' ').toLowerCase()`.

When adding an item (manually or from a recipe):
| Existing state | Result |
| --- | --- |
| Not on list | Added to **Now** |
| Already in **Now** | Skipped (not duplicated); brief UI feedback |
| Already in **Later** | Promoted (moved) to **Now** (not duplicated); brief UI feedback |
| Already in **Done** | Skipped (already bought; stays crossed out in **Done** until cleared); brief UI feedback |

#### 3. Touch Reordering & Moving Between Categories
- Every item in **Now** and **Later** has a dedicated **drag handle** (`touch-action: none` on the handle only, so normal vertical scrolling on mobile is never hijacked).
- Optimized for **phone touch interaction** via Pointer Events (`pointerdown` / `pointermove` / `pointerup` / `pointercancel`); no desktop mouse-specific controls or hover affordances required.
- Users can drag items up/down within **Now**, up/down within **Later**, and across between **Now ↔ Later** (including dropping into an empty **Now** or **Later** zone).
- **Hard boundary:** Items **cannot** be dragged into or dropped onto **Done**, and **Done** items have no drag handle and cannot be dragged.
- **Accessibility fallback:** Active items also support keyboard move controls (`ArrowUp` / `ArrowDown` and move between **Now** / **Later**) so reordering remains accessible.

#### 4. Cooking Section (Markdown Recipes)
- Recipes live in `recipes/*.md` in the repository and are edited on desktop via Git. (V1 includes a single lightweight sample recipe for testing/verification; you will drop in your real recipes once the app is finished.)
- Each recipe starts with **YAML frontmatter** containing its title and plain-name shopping items:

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
- 2 tbsp olive oil

## Steps
1. Boil salted water and cook pasta until al dente.
2. Gently sauté sliced garlic in olive oil, add tomatoes, and simmer 15 minutes.
```

- **Build-time compilation:** Bun's build script reads `recipes/*.md`, parses and validates YAML frontmatter, renders the markdown body to safe sanitized HTML, and emits a static module bundled into `dist/`. Invalid frontmatter fails the build early.
- **Recipe list & detail view:**
  - Browse/search recipes in the **Cooking** view.
  - At the top of each recipe, display its `shopping` items with checkboxes **unchecked by default**, live status badges (already in **Now** / **Later** / **Done**), an **"Add all"** button, and an **"Add selected"** button (disabled when nothing is checked).
  - Clicking **"Add all"** or **"Add selected"** applies the exact duplicate-prevention rules above and shows a concise summary (e.g. `"Added 3, moved 1 to Now, skipped 2"`).

#### 5. Visual Design, Icon & Offline PWA (GitHub Pages)
- **Mobile-first dark theme only:** Clean, high-contrast dark UI (`color-scheme: dark`, dark surface hierarchy, crisp typography, generous `44px × 44px` minimum touch targets, bottom navigation or compact sticky header tuned for one-handed phone use). No light mode.
- **Shopping app icon:** Custom crisp shopping basket/bag icon bundled as SVG favicon + PNG `192×192` and `512×512` (including maskable) icons referenced in `manifest.webmanifest` and `index.html`.
- **Subpath-safe assets:** All script, CSS, icon, manifest, and Service Worker paths are relative (`./`) so deployment at `https://<user>.github.io/<repo>/` works without hardcoding a repo name.
- **Service Worker (`sw.js`):** Generated/versioned at build time with a precache manifest of every built asset (HTML, JS, CSS, icons, bundled recipes). Serves offline with zero network reception.
- **Fresh recipe updates:** When online, the browser checks for an updated `sw.js`; on update, caches refresh and a subtle `"Update available — Reload"` banner lets you pull in newly pushed recipes without losing `localStorage` data.
- **Web App Manifest:** Supports "Add to Home Screen" / PWA installation on Android (`display: standalone`, dark `theme_color` and `background_color`).

---

## Tech Stack

- **UI Framework:** `lit` (v3.x) Web Components
- **Language:** TypeScript (strict mode)
- **Runtime, Bundler & Test Runner:** `bun` (v1.4+, `Bun.build()` + `bun test` — no Rollup)
- **Markdown & Frontmatter (build-time devDependencies):**
  - `yaml` (or Bun's built-in YAML support) for YAML frontmatter
  - `marked` + `sanitize-html` (or equivalent sanitizer) at build time so no markdown parser ships to the browser and recipe HTML is XSS-safe
- **Persistence:** Browser `localStorage` (versioned key `shopping-list:v1`)
- **Target Browser:** Latest Android Chrome only — assume modern platform APIs (`crypto.randomUUID()`, Pointer Events, modern CSS) are always available with no legacy fallbacks or polyfills
- **Hosting / CI:** GitHub Actions deploying `dist/` to GitHub Pages (`actions/deploy-pages`)

---

## Commands

```bash
# Install dependencies
bun install

# Build production static bundle (compiles recipes, bundles Lit app, generates sw.js) -> dist/
bun run build

# Local dev server with rebuild on change
bun run dev

# Preview production dist/ build locally (for testing Service Worker & offline mode)
bun run preview

# Run unit & component tests
bun test

# Run tests with coverage
bun test --coverage

# Type-check TypeScript
bun run typecheck
```

---

## Project Structure

```text
.
├── recipes/                          # User-authored recipe markdown files (*.md)
│   └── example-pasta-pomodoro.md     # Minimal starter example (replaced with your recipes after V1)
├── libs/                             # Build-time utilities (never bundled directly to browser)
│   ├── parse-recipe.ts               # YAML frontmatter + markdown parser & HTML sanitizer
│   └── pwa-build.ts                  # Recipe module generator & versioned SW stamper
├── src/
│   ├── index.html                    # App shell (dark theme-color, shopping icons, manifest, relative ./ paths)
│   ├── main.ts                       # Entry point + Service Worker registration
│   ├── state/
│   │   ├── types.ts                  # ShoppingItem, ActiveGroup ('now'|'later'), ItemGroup, Recipe types
│   │   ├── normalize.ts              # Plain-name normalization & validation
│   │   └── shopping-store.ts         # Pure state transitions + localStorage persistence
│   ├── recipes/
│   │   └── recipes-data.generated.ts # Generated by build script (gitignored)
│   ├── components/
│   │   ├── app-shell.ts              # Mobile-first dark shell, Shopping/Cooking nav, update toast
│   │   ├── shopping-list-view.ts     # Add input, Now / Later / Done sections, Delete all done button
│   │   ├── shopping-item-row.ts      # Checkbox, inline edit, delete button, touch drag handle
│   │   ├── touch-reorder.ts          # Touch-first pointer drag-and-drop controller (Now ↔ Later only)
│   │   ├── cooking-view.ts           # Recipe list + search + recipe detail selector
│   │   └── recipe-detail.ts          # Top shopping selector (unchecked by default, Add all / Add selected) + body
│   ├── styles/
│   │   └── tokens.css                # Mobile-first dark-only design tokens & layout primitives
│   └── pwa/
│       ├── manifest.webmanifest      # Standalone dark PWA manifest with shopping icons (relative paths)
│       ├── register-sw.ts            # Service Worker registration & update notification helper
│       ├── icons/                    # Shopping icon SVG + 192x192 / 512x512 PNGs
│       └── sw.template.js            # Service Worker template stamped with build hash + precache list
├── scripts/
│   ├── build.ts                      # Bun build script: compile recipes -> Bun.build -> stamp sw.js -> dist/
│   └── dev.ts                        # Local Bun dev/preview server
├── tests/
│   ├── shopping-store.test.ts        # Dedup, Later->Now promotion, check/uncheck previousGroup, edit, delete, reorder
│   ├── parse-recipe.test.ts          # Frontmatter parsing, validation errors, markdown rendering & sanitization
│   └── components.test.ts            # Lit component rendering & event behavior
├── docs/
│   └── shopping-list/
│       ├── 1_intent.md               # Confirmed Statement of Intent
│       ├── 2_spec.md                 # This specification
│       ├── 3_plan.md                 # Implementation plan
│       └── 4_todo.md                 # Ordered task breakdown & checkpoints
├── .github/
│   └── workflows/deploy.yml          # GitHub Actions build + GitHub Pages deploy
├── package.json
└── tsconfig.json
```

---

## Data Model

```ts
export type ActiveGroup = 'now' | 'later';
export type ItemGroup = ActiveGroup | 'done';

export interface ShoppingItem {
  id: string;
  name: string;                  // Display name, trimmed, no units
  group: ItemGroup;
  previousGroup?: ActiveGroup;   // Recorded when ticked so unticking restores it to 'now' or 'later'
  order: number;                 // Ordering within its group
}

export interface PersistedStateV1 {
  version: 1;
  items: ShoppingItem[];
}

export interface Recipe {
  slug: string;                  // Derived from filename (e.g., "pasta-pomodoro")
  title: string;                 // From YAML frontmatter `title`
  shopping: string[];            // From YAML frontmatter `shopping` (plain names)
  bodyHtml: string;              // Sanitized HTML rendered from markdown body
}
```

---

## Code Style

- **Lit 3 + TypeScript** with explicit properties, custom events bubbling up state changes, native ECMAScript `#` private fields and methods (instead of TypeScript `private` — using `protected` only on decorated Lit `@state()` fields), and pure logic separated into `src/state/` so business rules are unit-testable without DOM overhead.
- **No `innerHTML` on untrusted strings:** Recipe HTML is sanitized during build and rendered via Lit's `unsafeHTML` only for build-sanitized static recipe content; all user-entered shopping item names are rendered strictly through Lit's default escaped text bindings.
- **Mobile-first dark-only touch targets:** Minimum `44px × 44px` hit areas for checkboxes, drag handles, and action buttons; `color-scheme: dark`.

```ts
import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { ShoppingItem } from '../state/types';

@customElement('shopping-item-row')
export class ShoppingItemRow extends LitElement {
  static styles = css`
    :host {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 44px;
    }
    .drag-handle {
      touch-action: none;
      min-width: 44px;
      min-height: 44px;
      display: grid;
      place-items: center;
    }
  `;

  @property({ attribute: false }) item!: ShoppingItem;

  #onToggle() {
    this.dispatchEvent(
      new CustomEvent('item-toggle', {
        detail: { id: this.item.id },
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    const done = this.item.group === 'done';
    return html`
      ${!done ? html`<button class="drag-handle" aria-label="Reorder ${this.item.name}">⋮⋮</button>` : ''}
      <label>
        <input type="checkbox" .checked=${done} @change=${this.#onToggle} />
        <span>${this.item.name}</span>
      </label>
    `;
  }
}
```

---

## Testing Strategy

- **Unit tests (`bun test`):**
  - `tests/shopping-store.test.ts`: 100% branch coverage on add, case-insensitive deduplication, **Later → Now** promotion, **Done** skip, tick (`previousGroup` saved), untick (restored to `previousGroup`), inline rename (including duplicate rejection), single delete, delete all **Done**, reorder within group, move across **Now ↔ Later**, rejection of any move into/out of **Done**, and corrupt/empty `localStorage` recovery.
  - `tests/parse-recipe.test.ts`: Valid YAML frontmatter, missing `title`/`shopping` errors, duplicate/blank entries in frontmatter, markdown-to-HTML rendering, and XSS sanitization of raw HTML/scripts inside recipe markdown.
- **Component & Browser Verification:**
  - Component tests for Lit rendering and state-to-UI sync.
  - Real-browser verification against `bun run preview` (mobile viewport with touch emulation) confirming:
    - Touch drag-and-drop works via drag handles without breaking mobile scroll
    - Dropping onto **Done** is impossible
    - Offline mode works (reloading offline serves dark-mode UI, shopping icon, compiled recipes, and persisted `localStorage`)
    - Zero console errors.

---

## Boundaries

- **Always:**
  - Run `bun test`, `bun run typecheck`, and `bun run build` before considering any task complete.
  - Keep all asset paths relative so GitHub Pages subpath hosting works out of the box.
  - Preserve `localStorage` schema compatibility (`version: 1`) and guard against corrupted storage JSON.
  - Validate YAML frontmatter and sanitize rendered markdown HTML at build time.
- **Ask first:**
  - Adding runtime npm dependencies beyond `lit`.
  - Changing the recipe YAML frontmatter schema (`title`, `shopping`).
  - Changing the `localStorage` schema version or storage key.
- **Never:**
  - Introduce Rollup, a backend server, or user accounts.
  - Add light-mode theming or theme toggles.
  - Allow dragging or dropping any item into the **Done** group.
  - Parse or merge quantities/units on shopping list items.
  - Commit secrets or generated `dist/` build artifacts to the main branch (deploy `dist/` via GitHub Actions).

---

## Success Criteria

- [x] `bun run build` produces a self-contained static `dist/` folder with no Rollup dependency.
- [x] Clean mobile-first **dark-mode-only** UI with a **shopping app icon** (favicon and Android PWA manifest icons).
- [x] App works completely offline after first visit (reloading offline serves the UI, `localStorage` list, and all compiled markdown recipes).
- [x] Checking an item crosses it out and moves it to the bottom **Done** group; unchecking restores it to its previous group (**Now** or **Later**).
- [x] **"Delete all done"** removes all **Done** items without affecting **Now** or **Later** items.
- [x] Items can be edited inline and deleted individually.
- [x] Active items can be reordered up/down and moved between **Now** and **Later** by touch via a drag handle, without interfering with normal touch scrolling, and cannot be dropped into **Done**.
- [x] Cooking section lists recipes compiled from `recipes/*.md`, shows each recipe's YAML frontmatter shopping items at the top with checkboxes **unchecked by default**, and supports both **"Add all"** and **"Add selected"**.
- [x] Adding duplicates (case-insensitive plain name) never creates a second item: existing **Later** items promote to **Now**; existing **Now** or **Done** items are skipped with feedback.
- [x] GitHub Actions workflow deploys `dist/` cleanly to GitHub Pages with working subpath assets and Service Worker updates when new recipes are pushed.

---

## Out of Scope (Deferred)

- **iOS / Safari PWA quirks (`apple-touch-icon`, iOS meta tags):** Target phone is Android only.
- **Mouse-specific drag controls:** Phone/touch-first interaction only in V1.
- **Light mode / theme switcher:** Dark-mode-only UI in V1.
- **Cross-device sync / backend / accounts:** Explicitly single-device `localStorage` for V1; no server or auth needed.
- **In-app recipe editor:** Recipes are edited as `.md` files on desktop and synced via Git/GitHub.
- **Master ingredient ID registry / autocomplete:** Deferred to keep recipe authoring frictionless with plain case-insensitive names.
- **Unit & quantity parsing/merging (e.g., `200ml` + `500ml`):** Excluded by design; shopping list uses plain item names while recipe bodies hold measurements.
- **Supermarket aisle/category auto-sorting:** Manual touch drag-and-drop ordering covers V1 needs.
- **Multi-user / shared household lists:** Personal V1 app only.

---

## Open Questions

None — all V1 decisions are resolved.
