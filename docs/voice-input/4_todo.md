# Task List: Voice Input (Gemini-Powered) — V1

Source plan: [3_plan.md](./3_plan.md) · Source spec: [2_spec.md](./2_spec.md)

---

## Task 1: Extend `ShoppingStore` for targeted `now` / `later` item additions

**Description:** Add optional `targetGroup: ActiveGroup = 'now'` support to `ShoppingStore` (plus a batch helper accepting `{ name, group }[]`) so voice input can add items directly to **Now** or explicitly to **Later** while preserving exact existing deduplication and **Later → Now** promotion rules without ever demoting an existing **Now** item.

**Acceptance criteria:**
- [x] Adding a new item with `targetGroup: 'later'` inserts it into **Later**; adding an existing **Now**, **Later**, or **Done** item with `targetGroup: 'later'` skips it without demoting **Now** items
- [x] Adding to `'now'` (default) keeps 100% existing behavior (new → **Now**, existing **Later** → promoted to **Now**, existing **Now**/**Done** → skipped) and preserves `shopping-list:v1` compatibility
- [x] Batch addition with mixed `'now'` / `'later'` items commits once to `localStorage` and returns accurate `AddManyResult` counts

**Verification:**
- [x] Tests pass: `bun test tests/shopping-store.test.ts`
- [x] Typecheck passes: `bun run typecheck`
- [x] Build succeeds: `bun run build`

**Dependencies:** None

**Files likely touched:**
- `src/state/types.ts`
- `src/state/shopping-store.ts`
- `tests/shopping-store.test.ts`

**Estimated scope:** Small (3 files)

---

## Task 2: Add voice domain types and `localStorage` API key settings store

**Description:** Define the shared voice domain types (`VoiceStatus`, `ExtractedVoiceItem`, `VoiceSettingsV1`, `VoiceErrorCode`) and implement `VoiceSettingsStore` to persist, trim, clear, and safely recover the personal Gemini API key under `shopping-list:voice-settings:v1` independently of `shopping-list:v1`.

**Acceptance criteria:**
- [x] `VoiceSettingsStore` saves, retrieves (trimmed), and clears `geminiApiKey` under `shopping-list:voice-settings:v1` via injectable `StorageLike`
- [x] Missing, malformed, or wrong-version `localStorage` JSON recovers safely to `null` without throwing, and storage write errors are handled gracefully
- [x] Clearing the key removes the entry cleanly and never touches `shopping-list:v1`

**Verification:**
- [x] Tests pass: `bun test tests/voice-settings.test.ts`
- [x] Typecheck passes: `bun run typecheck`
- [x] Build succeeds: `bun run build`

**Dependencies:** None

**Files likely touched:**
- `src/voice/types.ts`
- `src/voice/voice-settings-store.ts`
- `tests/voice-settings.test.ts`

**Estimated scope:** Small (3 files)

---

## Task 3: Implement Gemini REST structured item parser (`gemini-3.8-flash`)

**Description:** Build `src/voice/gemini-client.ts` using native browser `fetch()` against `generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent` with the `x-goog-api-key` header, strict JSON `responseSchema`, `15_000 ms` `AbortController` timeout, existing-list naming context, and defensive response normalization.

**Acceptance criteria:**
- [x] Sends `POST` with `x-goog-api-key` header (never query param), `responseMimeType: "application/json"`, `responseSchema`, system prompt covering natural lists / self-corrections / meal inference / plain no-unit names / explicit `"for later"`, and current item names as context
- [x] Defensively validates and normalizes returned JSON via `cleanItemName()`, defaults unknown groups to `'now'`, drops blank entries, and deduplicates case-insensitively within the batch
- [x] Maps `401`/`403`/invalid-key `400`, `429`, network failures, `15_000 ms` timeout, user abort, and invalid JSON to typed `VoiceError` codes without leaking the API key

**Verification:**
- [x] Tests pass: `bun test tests/gemini-client.test.ts`
- [x] Typecheck passes: `bun run typecheck`
- [x] Build succeeds: `bun run build`

**Dependencies:** Task 2

**Files likely touched:**
- `src/voice/gemini-client.ts`
- `tests/gemini-client.test.ts`

**Estimated scope:** Small (2 files)

---

## Task 4: Implement Web Speech API capture wrapper (`en-US`)

**Description:** Create a thin, testable `src/voice/speech-capture.ts` wrapper around `window.SpeechRecognition ?? window.webkitSpeechRecognition` configured for single-shot English (`en-US`) dictation with live interim transcript callbacks, early stop, cancel/abort, and typed error mapping.

**Acceptance criteria:**
- [x] Detects browser support cleanly and configures `lang = 'en-US'`, `interimResults = true`, `continuous = false`, `maxAlternatives = 1`
- [x] Streams live interim text via callback, resolves with final trimmed transcript on speech end or manual stop, and resolves/rejects cleanly on cancel without leaking event handlers
- [x] Maps `not-allowed`/`service-not-allowed` → `mic-denied`, `no-speech` → `no-speech`, and network/audio errors to typed `VoiceErrorCode` values

**Verification:**
- [x] Tests pass: `bun test tests/speech-capture.test.ts`
- [x] Typecheck passes: `bun run typecheck`
- [x] Build succeeds: `bun run build`

**Dependencies:** Task 2

**Files likely touched:**
- `src/voice/speech-capture.ts`
- `tests/speech-capture.test.ts`

**Estimated scope:** Small (2 files)

---

## Checkpoint 1: After Tasks 1–4
- [x] All unit tests pass (`bun test`) covering `ShoppingStore`, `VoiceSettingsStore`, `gemini-client`, and `speech-capture`
- [x] `bun run typecheck` and `bun run build` pass with zero errors and zero new runtime dependencies
- [x] Ready to build UI components on top of tested pure modules

---

## Task 5: Build personal Gemini API key Settings `<dialog>` in `<app-shell>`

**Description:** Build `<voice-settings-dialog>` using native `<dialog>.showModal()` styled with the existing dark tokens (`44×44px` minimum touch targets), and mount it in `<app-shell>` behind a header gear icon button so the user can save, reveal/hide, or remove their Google AI Studio API key locally.

**Acceptance criteria:**
- [x] Header gear button (`44×44px`) opens the dark-mode `<dialog>` with password-masked API key input, Show/Hide toggle, Google AI Studio link (`noopener noreferrer`), **Save**, and **Remove key** buttons
- [x] Saving persists trimmed key via `VoiceSettingsStore`, rejecting blank submits cleanly; removing deletes the key; Escape, Close button, and backdrop click dismiss the dialog cleanly
- [x] `<app-shell>` exposes an event/method so `<shopping-list-view>` can open Settings with a contextual prompt when the mic button is tapped without a key

**Verification:**
- [x] Tests pass: `bun test tests/components.test.ts`
- [x] Typecheck & build succeed: `bun run typecheck && bun run build`
- [x] Manual check: open `bun run preview` in `390×844` viewport, open Settings dialog, save/reveal/reload/remove a test key, confirm zero console errors and `shopping-list:v1` intact

**Dependencies:** Task 2

**Files likely touched:**
- `src/components/voice-settings-dialog.ts`
- `src/components/app-shell.ts`
- `tests/components.test.ts`

**Estimated scope:** Medium (3 files)

---

## Task 6: Add voice mic button, live listening strip & direct-add wiring in `<shopping-list-view>`

**Description:** Add the `48×48px` microphone button beside **Add** in `<shopping-list-view>`, wire the `idle` → `listening` → `processing` → `idle` lifecycle (pre-flight support/offline/API-key checks, live interim transcript strip with Cancel, Gemini extraction, direct-add to `ShoppingStore`), and extend `src/components/feedback.ts` with concise voice result and error toast formatters.

**Acceptance criteria:**
- [x] Tapping the mic runs pre-flight checks (unsupported browser toast, offline warning toast, missing key → opens Settings dialog) before starting `en-US` speech capture
- [x] While `listening`, button highlights with `aria-pressed="true"` and an inline status strip shows live interim text + Cancel; while `processing`, strip shows `"Understanding…"` with an abortable Cancel button (`aria-busy="true"`)
- [x] Extracted items are added straight into `ShoppingStore` with zero confirmation popup, honoring `now`/`later` and dedup rules, and emitting a concise voice toast (named for 1–3 items, batch summary for larger sets, or actionable error toast on failure)

**Verification:**
- [x] Tests pass: `bun test`
- [x] Typecheck & build succeed: `bun run typecheck && bun run build`
- [x] Manual check: verify voice button layout, missing-key Settings redirect, offline warning toast, and offline PWA reload in `bun run preview` (`390×844`)

**Dependencies:** Task 1, Task 3, Task 4, Task 5

**Files likely touched:**
- `src/components/feedback.ts`
- `src/components/shopping-list-view.ts`
- `src/components/app-shell.ts`
- `tests/components.test.ts`

**Estimated scope:** Medium (4 files)

---

## Checkpoint 2: Release Ready (After Tasks 5–6)
- [x] `bun test --coverage`, `bun run typecheck`, and `bun run build` all pass cleanly
- [x] Every success criterion in [2_spec.md](./2_spec.md) verified (mobile viewport, offline reload preserved, zero console errors, zero API key leaks)
- [x] Ready for human review and real kitchen testing on Android Chrome with your Google AI Studio key
