# Implementation Plan: Voice Input (Gemini-Powered) — V1

Source spec: [2_spec.md](./2_spec.md) · Source intent: [1_intent.md](./1_intent.md)

## Overview

Add one-tap English voice input to the existing Android Chrome shopping-list PWA using Chrome's Web Speech API (`en-US`) for live speech-to-text and direct browser `fetch()` calls to `gemini-3.8-flash` using a personal Google AI Studio API key stored locally in `localStorage`. Extracted items (supporting natural phrasing, rambling self-corrections, meal ingredient inference, and explicit `"for later"` routing) land straight into `ShoppingStore` with zero confirmation popup, zero backend, and zero added runtime dependencies, while preserving 100% offline functionality for the rest of the app.

## Architecture Decisions

- **Pure, injectable voice modules (`src/voice/`):** Separate `VoiceSettingsStore`, `extractItemsWithGemini`, and `SpeechCapture` from Lit components, accepting injectable `StorageLike`, `fetchImpl`, `AbortSignal`, and `SpeechRecognition` constructors so every edge case (invalid key, 429 rate limit, timeout, abort, mic denied, silence, malformed JSON) is deterministically unit-tested under `bun test`.
- **Isolated API key persistence (`shopping-list:voice-settings:v1`):** Store the personal Gemini API key in its own `localStorage` entry so the existing shopping list schema (`shopping-list:v1`) is completely untouched. Send the key exclusively via the `x-goog-api-key` HTTP header (never in URL query strings, toasts, or logs).
- **Non-demoting `later` additions in `ShoppingStore`:** Extend `ShoppingStore` with optional target-group support (`'now' | 'later'`, defaulting to `'now'`). Adding to `'now'` preserves exact existing behavior (including **Later → Now** promotion); adding to `'later'` inserts new items into **Later** and skips any item already in **Now**, **Later**, or **Done** so urgent items are never accidentally demoted.
- **Native `<dialog>` for Settings (`<voice-settings-dialog>`):** Use standard `<dialog>.showModal()` styled with existing dark tokens for accessibility, focus trapping, Escape dismiss, and backdrop light-dismiss with zero modal library overhead.
- **No Service Worker changes required:** `src/pwa/sw.template.js` already ignores non-GET and cross-origin requests, so `POST` calls to `generativelanguage.googleapis.com` bypass the Service Worker naturally without caching or interfering with offline precaching.

## Dependency Graph

```text
Task 1: ShoppingStore target-group ('now' | 'later') support
  └─────────────────────────────────────────────────────────┐
                                                            ▼
Task 2: Voice types & localStorage API key store     Task 6: Voice button, live strip & direct-add wiring
  ├── Task 3: Gemini REST structured item parser ───────────┤
  ├── Task 4: Web Speech API capture wrapper ───────────────┤
  └── Task 5: Personal API key Settings <dialog> ───────────┘
```

## Task List

Detailed tasks with acceptance criteria and verification steps are tracked in [4_todo.md](./4_todo.md).

### Phase 1: Pure State & Voice Services
- [x] Task 1: Extend `ShoppingStore` for targeted `now` / `later` item additions
- [x] Task 2: Add voice domain types and `localStorage` API key settings store
- [x] Task 3: Implement Gemini REST structured item parser (`gemini-3.8-flash`)
- [x] Task 4: Implement Web Speech API capture wrapper (`en-US`)

### Checkpoint 1: Core Modules Verified
- [x] `bun test`, `bun run typecheck`, and `bun run build` pass cleanly; all voice parsing, storage, capture, and non-demotion rules unit-tested

### Phase 2: Settings Dialog & Voice UI Integration
- [x] Task 5: Build personal Gemini API key Settings `<dialog>` in `<app-shell>`
- [x] Task 6: Add voice mic button, live listening strip & direct-add wiring in `<shopping-list-view>`

### Checkpoint 2: Release Ready
- [x] All acceptance criteria in [2_spec.md](./2_spec.md) met; `bun test --coverage`, `bun run typecheck`, and `bun run build` pass; verified in mobile viewport (`390×844`) including offline mode

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Android Chrome `SpeechRecognition` quirks (duplicate final results, `webkitSpeechRecognition` prefix, silent timeouts) | High | Normalize `window.SpeechRecognition ?? window.webkitSpeechRecognition`, assemble transcript cleanly from `event.results`, ignore duplicate/post-cancel events, and cover lifecycle states in `tests/speech-capture.test.ts` |
| Gemini returns malformed JSON, units/quantities, or unexpected group names despite `responseSchema` | Medium | Enforce strict `responseSchema` + clear system prompt, defensively parse JSON, clean names via `cleanItemName()`, default unknown groups to `'now'`, and deduplicate within the batch |
| Personal API key accidentally exposed in URLs, logs, or error toasts | High | Pass key strictly via `x-goog-api-key` header, never log the key or echo raw response bodies containing request headers, mask input with `type="password"` by default |
| Free-tier rate limits (`429`), bad key (`401`/`403`), or hung kitchen Wi-Fi | Medium | Enforce a `15_000 ms` `AbortController` timeout, support user Cancel during `processing`, and map every error code to an actionable toast |
| Offline PWA regression when testing or shopping without reception | High | Keep `shopping-list:v1` untouched, guard voice tap with `navigator.onLine`, and verify offline reload + CRUD in DevTools during Checkpoint 2 |

## Parallelization Opportunities

- **Task 1** (`ShoppingStore`) and **Task 2** (voice types + key store) are completely independent and can run in parallel.
- Once **Task 2** completes, **Task 3** (Gemini client), **Task 4** (Speech capture), and **Task 5** (Settings `<dialog>`) have no mutual dependencies and can be implemented independently before **Task 6** wires everything into `<shopping-list-view>`.

## Open Questions

None — all requirements are locked in [2_spec.md](./2_spec.md).
