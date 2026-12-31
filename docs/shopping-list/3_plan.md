# Implementation Plan: Shopping List & Cooking App — V1

Source spec: [spec.md](./2_spec.md)

## Overview

Build an offline-first, dark-mode-only Android PWA shopping list and recipe companion using Lit 3 web components, TypeScript, and Bun (no Rollup), persisted in `localStorage` and deployed statically to GitHub Pages. Work is sliced vertically into four phases — Foundation & State, Shopping List & Touch Reordering, Cooking Section (Markdown Recipes), and Android PWA & GitHub Pages Deploy — with explicit verification checkpoints after every two tasks.

## Architecture Decisions

- **Pure state engine separated from Lit UI (`src/state/`):** All deduplication, **Later → Now** promotion, **Done** skipping, `previousGroup` restore, inline edit validation, and reorder/move boundaries live in pure TypeScript functions backed by a `localStorage` adapter (`shopping-list:v1`). This guarantees 100% unit-testable rules before touching DOM code.
- **Single Bun build script (`scripts/build.ts`):** Orchestrates recipe compilation (`recipes/*.md` → `src/recipes/recipes-data.generated.ts`), Lit + TypeScript bundling via `Bun.build()`, static asset copying, and content-hashed Service Worker generation (`dist/sw.js`). Also exposes `--dev` and `--preview` modes (or pairs with `scripts/dev.ts`) so there is zero Rollup or Vite dependency.
- **Build-time markdown compilation & sanitization:** `recipes/*.md` YAML frontmatter (`title`, `shopping`) is validated and markdown bodies are compiled to allowlist-sanitized HTML during `bun run build`. Invalid frontmatter fails CI immediately, and zero markdown parser weight ships to the phone.
- **Touch-first Pointer Events reordering (`src/components/touch-reorder.ts`):** Uses Pointer Events (`pointerdown` / `pointermove` / `pointerup` / `pointercancel`) with `setPointerCapture` bound exclusively to each active row's `44×44px` drag handle (`touch-action: none` on the handle only). Normal touch scrolling stays native, and the **Done** container is never registered as a valid drop target.
- **Relative-path Android PWA & update flow:** All URLs in `index.html`, `manifest.webmanifest`, and `sw.js` use `./` relative paths so GitHub Pages subpath hosting (`https://<user>.github.io/<repo>/`) works without hardcoding the repo name. New deploys refresh the precache under a new content-hashed cache name and surface an in-app `"Update available — Reload"` banner without touching `localStorage`.

## Dependency Graph

```text
Task 1: Bun + Lit + TS scaffold & build pipeline
  ├── Task 2: Shopping store & localStorage persistence
  │     ├── Task 3: Dark-mode UI shell & Shopping List CRUD
  │     │     └── Task 4: Touch drag-and-drop (Now ↔ Later only)
  │     └── Task 6: Cooking UI & recipe-to-list actions
  ├── Task 5: Build-time recipe YAML + markdown compiler
  │     └── Task 6 (depends on Task 2 + Task 5)
  └── Task 7: Shopping icons, Android PWA manifest & Service Worker
        └── Task 8: GitHub Pages CI deploy & end-to-end verification
```

## Task List

Tasks are tracked in detail with acceptance criteria and verification steps in [4_todo.md](./4_todo.md).

### Phase 1: Foundation & Core Shopping State
- [x] Task 1: Project scaffold & Bun build/preview pipeline
- [x] Task 2: Shopping list state store, normalization & `localStorage` persistence

### Checkpoint 1: Foundation
- [x] `bun test`, `bun run typecheck`, and `bun run build` pass cleanly; all state transitions verified

### Phase 2: Shopping List UI & Touch Reordering
- [x] Task 3: Mobile-first dark theme, App Shell & Shopping List CRUD UI
- [x] Task 4: Touch drag-and-drop reordering between **Now** and **Later** (blocked from **Done**)

### Checkpoint 2: Shopping List
- [x] All unit & component tests pass; Shopping List CRUD and touch drag-and-drop verified in mobile viewport

### Phase 3: Cooking Section (Markdown Recipes)
- [x] Task 5: Build-time markdown recipe & YAML frontmatter compiler
- [x] Task 6: Cooking section UI & recipe-to-shopping-list integration

### Checkpoint 3: Cooking Section
- [x] All tests pass; adding recipe items ("Add all" and "Add selected") verified with dedup/promotion/skip rules

### Phase 4: Offline Android PWA & GitHub Pages Deploy
- [x] Task 7: Shopping app icons, Android PWA manifest, Service Worker & update banner
- [x] Task 8: GitHub Actions Pages workflow, README & end-to-end offline/subpath verification

### Checkpoint 4: Release Ready
- [x] All acceptance criteria in [2_spec.md](./2_spec.md) met, offline reload verified, ready for your real recipes

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Lit 3 decorator behavior with Bun's TS transpiler | High | Configure `experimentalDecorators: true` + `useDefineForClassFields: false` in `tsconfig.json` and verify reactive re-rendering immediately in Task 1/3 |
| Touch drag-and-drop fighting native vertical scrolling on Android | High | Apply `touch-action: none` strictly to the `44×44px` drag handle and use `setPointerCapture`; verify in mobile touch emulation |
| Subpath asset breakage on GitHub Pages (`/<repo>/`) | Medium | Enforce `./` relative paths across `index.html`, `manifest.webmanifest`, and `sw.js`; test preview served under a `/shoppping-list/` subpath |
| Stale Service Worker caching old recipes after GitHub push | Medium | Stamp a deterministic content hash into `CACHE_NAME` on every build, purge old caches on `activate`, and show an `"Update available — Reload"` banner |
| Unsafe HTML inside markdown recipes | Low | Sanitize compiled markdown HTML at build time with a strict tag/attribute allowlist and cover with unit tests |

## Parallelization Opportunities

- After Task 1 completes, **Task 2** (shopping store) and **Task 5** (recipe compiler) have no shared dependency and can run sequentially or in parallel.
- Within this session, tasks will execute sequentially in dependency order so each increment is small, tested, and verified before moving on.

## Open Questions

None — all requirements were locked in [spec.md](./2_spec.md).
