# Task List: Shopping List & Cooking App — V1

Source plan: [3_plan.md](./3_plan.md) · Source spec: [2_spec.md](./2_spec.md)

---

## Task 1: Project scaffold & Bun build/preview pipeline

**Description:** Initialize the Bun + TypeScript + Lit 3 workspace, configure strict TypeScript settings compatible with Lit decorators, and create the Bun build script (plus local dev/preview server) that outputs a subpath-safe static `dist/` bundle with no Rollup dependency.

**Acceptance criteria:**
- [x] `bun install`, `bun run typecheck`, `bun run build`, and `bun test` all succeed cleanly
- [x] `dist/index.html` and bundled JS/CSS load via relative `./` paths with no Rollup dependency
- [x] `bun run preview` serves `dist/` locally (including optional subpath prefix testing) and renders a dark-themed shell without console errors

**Verification:**
- [x] Tests pass: `bun test`
- [x] Typecheck passes: `bun run typecheck`
- [x] Build succeeds: `bun run build`
- [x] Manual check: open `bun run preview` in browser and verify blank dark shell mounts cleanly

**Dependencies:** None

**Files likely touched:**
- `package.json`
- `tsconfig.json`
- `.gitignore`
- `scripts/build.ts`
- `scripts/dev.ts`
- `src/index.html`
- `src/main.ts`

**Estimated scope:** Medium (scaffold files)

---

## Task 2: Shopping list state store, normalization & `localStorage` persistence

**Description:** Implement the pure shopping list data model, plain-name normalizer, state transition functions, and `localStorage` persistence (`shopping-list:v1`) using TDD. Covers all **Now**, **Later**, and **Done** rules including deduplication, **Later → Now** promotion, **Done** skip, `previousGroup` restore on untick, inline rename uniqueness, single delete, delete all **Done**, and reorder/move guardrails.

**Acceptance criteria:**
- [x] Adding an item normalizes plain names case-insensitively: new items go to **Now**, existing **Later** items promote to **Now**, existing **Now** or **Done** items are skipped with structured result status
- [x] Ticking moves **Now**/**Later** items to **Done** with `previousGroup` saved; unticking restores to `previousGroup` (fallback `now`); inline edit rejects blank/duplicate names; single delete and delete-all-done work cleanly
- [x] Reorder/move operations work within and across **Now ↔ Later** and reject any move into or out of **Done**; corrupt or missing `localStorage` recovers safely to empty state

**Verification:**
- [x] Tests pass: `bun test tests/shopping-store.test.ts`
- [x] Typecheck passes: `bun run typecheck`
- [x] Build succeeds: `bun run build`

**Dependencies:** Task 1

**Files likely touched:**
- `src/state/types.ts`
- `src/state/normalize.ts`
- `src/state/shopping-store.ts`
- `tests/shopping-store.test.ts`

**Estimated scope:** Medium (4 files)

---

## Checkpoint 1: After Tasks 1–2
- [x] `bun test` passes with full coverage of state transition & persistence rules
- [x] `bun run typecheck` and `bun run build` succeed with zero warnings/errors
- [x] Standing Definition of Done (Correctness & Quality) cleared

---

## Task 3: Mobile-first dark theme, App Shell & Shopping List CRUD UI

**Description:** Build the mobile-first dark-mode-only design tokens, top-level `<app-shell>` navigation, `<shopping-list-view>`, and `<shopping-item-row>` Lit components wired to the shopping store. Support adding items, ticking/unticking across **Now** / **Later** / **Done**, inline editing, single-item deletion, "Delete all done", and subtle feedback toasts on duplicate/promotion actions.

**Acceptance criteria:**
- [x] Clean mobile-first dark-mode-only UI (`color-scheme: dark`, `44×44px` min touch targets) renders **Now**, **Later**, and **Done** sections in fixed order
- [x] Users can add items, tick to cross out into **Done**, untick back to previous group, edit item names inline (with duplicate error feedback), delete single items, and clear all **Done** items
- [x] Reloading the page restores the exact list state from `localStorage`

**Verification:**
- [x] Tests pass: `bun test tests/components.test.ts`
- [x] Typecheck & build succeed: `bun run typecheck && bun run build`
- [x] Manual check: verify all CRUD and duplicate/promotion flows in mobile viewport (`390×844`) with zero console errors

**Dependencies:** Task 2

**Files likely touched:**
- `src/styles/tokens.css`
- `src/components/app-shell.ts`
- `src/components/shopping-list-view.ts`
- `src/components/shopping-item-row.ts`
- `tests/components.test.ts`

**Estimated scope:** Medium (5 files)

---

## Task 4: Touch drag-and-drop reordering between Now and Later

**Description:** Implement the touch-first Pointer Events reorder controller bound to each active item's dedicated `44×44px` drag handle (`touch-action: none` on the handle only), plus accessible keyboard move controls. Allow dragging up/down within **Now**, within **Later**, and across **Now ↔ Later** (including dropping into an empty group) while making it impossible to drag items into or out of **Done**.

**Acceptance criteria:**
- [x] Dragging by the handle reorders items smoothly within **Now**, within **Later**, and between **Now ↔ Later** (including into an empty section) with clear visual drop feedback
- [x] Touching and scrolling anywhere outside the drag handle scrolls the page normally without triggering a drag
- [x] **Done** items have no drag handle and cannot be dragged; dragging any active item over **Done** never drops it into **Done**; keyboard fallback moves items cleanly

**Verification:**
- [x] Tests pass: `bun test tests/touch-reorder.test.ts`
- [x] Typecheck & build succeed: `bun run typecheck && bun run build`
- [x] Manual check: verify touch pointer dragging and scroll behavior in mobile viewport emulation, including attempting to drag into **Done**

**Dependencies:** Task 3

**Files likely touched:**
- `src/components/touch-reorder.ts`
- `src/components/shopping-list-view.ts`
- `src/components/shopping-item-row.ts`
- `tests/touch-reorder.test.ts`

**Estimated scope:** Medium (4 files)

---

## Checkpoint 2: After Tasks 3–4
- [x] All unit & component tests pass (`bun test`)
- [x] Application builds cleanly (`bun run build`)
- [x] End-to-end Shopping List CRUD + touch drag-and-drop verified in mobile browser viewport

---

## Task 5: Build-time markdown recipe & YAML frontmatter compiler

**Description:** Build and test the recipe parser (`src/recipes/parse-recipe.ts`) that reads `recipes/*.md`, validates YAML frontmatter (`title` and plain-name `shopping` array), converts markdown bodies into allowlist-sanitized HTML, and wire it into `scripts/build.ts` to emit `src/recipes/recipes-data.generated.ts`. Include one small example recipe (`recipes/example-pasta-pomodoro.md`) for testing until real recipes are added.

**Acceptance criteria:**
- [x] Valid `recipes/*.md` files compile into typed `Recipe[]` data bundled into `dist/` with sanitized HTML
- [x] Missing/invalid YAML frontmatter (`title` or `shopping`) throws a clear error that fails `bun run build`
- [x] Unsafe HTML / `<script>` tags inside recipe markdown are stripped during compilation

**Verification:**
- [x] Tests pass: `bun test tests/parse-recipe.test.ts`
- [x] Typecheck & build succeed: `bun run typecheck && bun run build`

**Dependencies:** Task 1

**Files likely touched:**
- `src/recipes/parse-recipe.ts`
- `recipes/example-pasta-pomodoro.md`
- `scripts/build.ts`
- `tests/parse-recipe.test.ts`

**Estimated scope:** Medium (4 files)

---

## Task 6: Cooking section UI & recipe-to-shopping-list integration

**Description:** Implement `<cooking-view>` (recipe list + search) and `<recipe-detail>` (top shopping items panel with checkboxes unchecked by default, live **Now** / **Later** / **Done** status badges, **"Add all"** and **"Add selected"** buttons, plus sanitized markdown recipe body) and connect them into `<app-shell>`.

**Acceptance criteria:**
- [x] Users can switch between **Shopping** and **Cooking** views and browse/search compiled recipes
- [x] Opening a recipe displays its frontmatter shopping items at the top with all checkboxes unchecked by default, live list status badges, **"Add all"**, and **"Add selected"** (disabled when nothing is checked)
- [x] Clicking **"Add all"** or **"Add selected"** applies the exact dedup/promotion/skip rules and shows a concise result toast (e.g., `"Added 2, moved 1 to Now, skipped 1"`)

**Verification:**
- [x] Tests pass: `bun test tests/cooking-components.test.ts`
- [x] Typecheck & build succeed: `bun run typecheck && bun run build`
- [x] Manual check: open example recipe in mobile viewport, test both "Add selected" and "Add all", confirm Shopping List updates without duplicates

**Dependencies:** Task 2, Task 5

**Files likely touched:**
- `src/components/cooking-view.ts`
- `src/components/recipe-detail.ts`
- `src/components/app-shell.ts`
- `tests/cooking-components.test.ts`

**Estimated scope:** Medium (4 files)

---

## Checkpoint 3: After Tasks 5–6
- [x] All unit & component tests pass (`bun test`)
- [x] Build succeeds (`bun run build`)
- [x] Full Shopping ↔ Cooking workflow verified end-to-end in mobile browser viewport

---

## Task 7: Shopping app icons, Android PWA manifest, Service Worker & update banner

**Description:** Add a clean custom shopping icon (SVG favicon + `192×192` and `512×512` PNGs), dark Android `manifest.webmanifest`, build-stamped Service Worker (`sw.js`) precaching all `dist/` assets with a content-hashed cache version, and an `"Update available — Reload"` banner in `<app-shell>` so newly pushed recipes refresh cleanly on Android without losing `localStorage`.

**Acceptance criteria:**
- [x] `dist/` contains relative-path `manifest.webmanifest`, shopping SVG + 192/512 PNG icons, and `sw.js` listing all built assets under a build-hashed cache key
- [x] After first visit, toggling offline mode in DevTools and reloading serves the full dark-mode app, shopping icon, recipes, and `localStorage` data with zero errors
- [x] Rebuilding with a modified recipe triggers the Service Worker update flow and refreshes cached recipes on reload while preserving `localStorage`

**Verification:**
- [x] Tests pass: `bun test`
- [x] Typecheck & build succeed: `bun run typecheck && bun run build`
- [x] Manual check: verify manifest, shopping icons, offline reload, and subpath serving (`/shoppping-list/`) in browser DevTools

**Dependencies:** Task 6

**Files likely touched:**
- `src/pwa/manifest.webmanifest`
- `src/pwa/icons/icon.svg` (+ `icon-192.png`, `icon-512.png`)
- `src/pwa/sw.template.js`
- `scripts/build.ts`
- `src/main.ts`
- `src/components/app-shell.ts`

**Estimated scope:** Medium (PWA assets + build/registration wiring)

---

## Task 8: GitHub Actions Pages workflow, README & release verification

**Description:** Add the GitHub Actions workflow (`.github/workflows/deploy.yml`) to run tests, typecheck, build `dist/` with Bun, and deploy to GitHub Pages via `actions/deploy-pages`, plus a concise `README.md` documenting local commands and how to add new recipe `.md` files. Run final end-to-end verification against all [2_spec.md](./2_spec.md) success criteria.

**Acceptance criteria:**
- [x] `.github/workflows/deploy.yml` installs Bun, runs `bun test`, `bun run typecheck`, `bun run build`, and deploys `dist/` to GitHub Pages
- [x] `README.md` documents local dev/build commands and the exact YAML frontmatter recipe format
- [x] Every success criterion in [2_spec.md](./2_spec.md) is verified against the built `dist/` app

**Verification:**
- [x] Tests pass: `bun test --coverage`
- [x] Typecheck & build succeed: `bun run typecheck && bun run build`
- [x] Manual check: review full checklist in `2_spec.md` and `definitions-of-done.md`

**Dependencies:** Task 7

**Files likely touched:**
- `.github/workflows/deploy.yml`
- `README.md`

**Estimated scope:** Small (2 files)

---

## Checkpoint 4: Release Complete
- [x] All tests pass, typecheck clean, production build succeeds
- [x] Offline reload, subpath assets, touch drag-and-drop, and recipe-to-list dedup all verified in real browser
- [x] Ready for human review and dropping in personal recipes
