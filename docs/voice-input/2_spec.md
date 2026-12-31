# Spec: Voice Input (Gemini-Powered) — V1

Source intent: [1_intent.md](./1_intent.md) · Base app spec: [../shopping-list/2_spec.md](../shopping-list/2_spec.md)

## Objective

Add a one-tap English voice input flow to the existing Android Chrome shopping-list PWA so you can stand in the kitchen, tap a microphone button, speak naturally—including multi-item sentences, rambling self-corrections, or meal ideas—and have Gemini parse the speech and directly add the resulting plain-name grocery items to your list with zero backend and zero paid service.

- **Primary user:** Personal use on an Android phone (Chrome PWA) in the kitchen while checking the fridge or deciding what to cook.
- **Core problem solved:** Typing groceries one by one on a phone in the kitchen is slow and awkward. Combining Chrome's built-in English speech recognition with your personal free-tier Gemini API key gives natural-language understanding (self-corrections + meal ingredient inference) while keeping the app a tiny, zero-backend static GitHub Pages PWA.

### Functional Requirements

#### 1. Voice Button & Listening Lifecycle
- **Placement:** A dedicated microphone button (`min-width: 48px; min-height: 48px`) placed right beside the **Add** button in `<shopping-list-view>`'s top `.add-form`.
- **State machine:** `idle` → `listening` → `processing` → `idle` (returning to `idle` on completion, cancel, or error).
- **Pre-flight checks on tap (when `idle`):**
  1. If `SpeechRecognition` / `webkitSpeechRecognition` is unavailable → show error toast (`"Voice input isn't supported in this browser"`).
  2. If `navigator.onLine === false` → show warning toast (`"Voice input needs an internet connection"`).
  3. If no Gemini API key is saved in local settings → open the Settings dialog with a brief prompt (`"Paste your Gemini API key to enable voice input"`) instead of starting capture.
- **Listening state (`listening`):**
  - Uses Chrome/Android Web Speech API (`lang = 'en-GB'`, `interimResults = true`, `continuous = false`, `maxAlternatives = 1`).
  - Mic button switches to an active stop state (`aria-pressed="true"`, clear visual highlight/pulse).
  - A compact status strip appears directly below the add form showing live interim speech text (or `"Listening…"` before words arrive) plus a **Cancel** button (`44×44px` min hit target).
  - Recognition finishes automatically on natural pause (Android Chrome behavior) or early if the user taps the mic button again; tapping **Cancel** aborts capture without calling Gemini.
- **Processing state (`processing`):**
  - If the final transcript is blank/whitespace, return to `idle` and show `"Didn't catch anything — try again"`.
  - Otherwise, keep the status strip visible showing `"Understanding…"` (with the captured transcript snippet) and a **Cancel** button that aborts the in-flight `fetch()` via `AbortController`.
  - Disable starting a second concurrent voice session while `processing` (`aria-busy="true"`).

#### 2. Gemini Item Extraction & Reasoning
- **Direct browser call:** `POST https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent` using standard `fetch()` (no SDK dependency).
- **Auth header:** Send `x-goog-api-key: <apiKey>` in request headers (never in the URL query string).
- **Timeout:** Enforce a `15_000 ms` timeout via `AbortController` so hung kitchen connections fail cleanly.
- **Structured JSON output:** Request `responseMimeType: "application/json"` with a strict `responseSchema`:
  ```json
  {
    "type": "OBJECT",
    "properties": {
      "items": {
        "type": "ARRAY",
        "items": {
          "type": "OBJECT",
          "properties": {
            "name": { "type": "STRING" },
            "group": { "type": "STRING", "enum": ["now", "later"] }
          },
          "required": ["name", "group"]
        }
      }
    },
    "required": ["items"]
  }
  ```
- **Extraction rules enforced via system instruction + post-validation:**
  - Parse natural English phrasing into individual grocery items (*"I still need meat, cheese, and pasta"* → `Meat`, `Cheese`, `Pasta`).
  - Resolve rambling self-corrections (*"add milk, wait no we have milk, get butter instead"* → `Butter`).
  - Infer standard grocery ingredients for meal requests (*"I'm making tacos, add what I need"* → core plain-name taco ingredients; honor explicit exclusions like *"except cheese"*).
  - Return **plain item names only**—strip quantities, units, and packaging (*"2 cans of crushed tomatoes"* → `"Crushed tomatoes"`), formatted cleanly in sentence case.
  - Default every item's `group` to `"now"`; set `"later"` only when the speaker explicitly asks to save an item for later (e.g., *"put olive oil in later"*).
  - Provide existing shopping list item names (plain names only) as read-only prompt context so Gemini aligns naming with existing entries when relevant (preventing near-duplicate wording).
  - Return `{"items": []}` if the speech contains no grocery items to add.
- **Client-side defensive validation:** Safely parse JSON, normalize every item via `cleanItemName()`, drop blank/invalid entries, default unexpected `group` values to `'now'`, and deduplicate within the returned batch.

#### 3. Direct-Add Integration & Feedback
- **Zero confirmation popup:** Validated items are added straight into `ShoppingStore` as soon as Gemini responds; unwanted items can be deleted individually on the list later.
- **Store group & deduplication rules** (extending `ShoppingStore` without breaking `shopping-list:v1`):
  - Adding to **`now`** (default): identical to existing rules — new → **Now**; existing **Later** → promoted to **Now**; existing **Now** or **Done** → skipped.
  - Adding to **`later`**: new → **Later**; existing **Now**, **Later**, or **Done** → skipped (never demotes an item already in **Now**).
- **Toast feedback:**
  - When 1–3 items are added/promoted and none skipped, list the names briefly (e.g., `"Added Meat, Cheese, Pasta"`).
  - Otherwise show a compact summary matching existing batch feedback (e.g., `"Added 5, moved 1 to Now, skipped 2"` or `"Skipped 2"`).
  - If Gemini returns zero items → info toast (`"No grocery items found in what you said"`).
- **Actionable error toasts:**
  - Mic permission denied (`not-allowed` / `service-not-allowed`) → `"Microphone blocked — allow mic access in Chrome"`
  - No speech (`no-speech`) → `"Didn't catch anything — try again"`
  - Unauthorized/invalid key (`401` / `403` / API key invalid `400`) → `"Gemini API key rejected — check Settings"`
  - Rate limit (`429`) → `"Gemini rate limit reached — try again in a moment"`
  - Timeout or network failure → `"Couldn't reach Gemini — check your connection"`

#### 4. Personal Gemini API Key Settings UI
- **Trigger:** Compact gear icon button (`44×44px` minimum touch target) on the right side of `<app-shell>`'s sticky header.
- **Dialog:** Native HTML `<dialog>` (`showModal()`) styled with existing dark tokens (`--bg-surface`, `--border-subtle`, `--accent`, dark `::backdrop`), dismissible via Close button, Escape key, or backdrop click.
- **Contents:**
  - API key input (`type="password"` by default, `autocomplete="off"`, `spellcheck="false"`) with a Show/Hide toggle button (`44×44px`).
  - **Gemini model** `<select>` dropdown defaulting to `gemini-3.8-flash` (`Gemini 3.8 Flash`, `Gemini 3.5 Flash-Lite`, `Gemini Flash Latest`), with automatic fallback across the remaining models on `503`/`429`/`404`.
  - One-line explanation that the key stays strictly in this browser's `localStorage` and is never sent anywhere except Google's Gemini API, plus a `target="_blank" rel="noopener noreferrer"` link to Google AI Studio (`https://aistudio.google.com/apikey`).
  - **Save** button (trims whitespace; ignores blank submit with inline validation) and **Remove key** button (shown when a key is saved).
  - Optional contextual banner when opened from the mic button while unconfigured.
- **Persistence:** Dedicated `localStorage` key `shopping-list:voice-settings:v1` (`{ version: 1, geminiApiKey: string }`), removed when cleared. Completely separate from `shopping-list:v1`.

#### 5. Offline Preservation
- Existing offline functionality (Shopping List CRUD, touch drag-and-drop, Cooking recipes, Service Worker precaching) must remain 100% functional with zero network reception.
- `sw.template.js` already ignores non-GET and cross-origin requests, so Gemini API `POST` calls bypass the Service Worker without caching responses or leaking headers.

---

## Tech Stack

Inherits the base app stack from [../shopping-list/2_spec.md](../shopping-list/2_spec.md):
- **UI Framework:** `lit` (v3.x) Web Components
- **Language:** TypeScript (strict mode)
- **Runtime, Bundler & Test Runner:** `bun` (`Bun.build()` + `bun test` — zero additional runtime npm dependencies)
- **Speech Capture:** Browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`)
- **AI Parsing:** Direct browser `fetch()` to Gemini REST API (`gemini-3.8-flash`)
- **Persistence:** Browser `localStorage` (`shopping-list:voice-settings:v1`, separate from `shopping-list:v1`)
- **Target Browser:** Latest Android Chrome PWA (modern APIs: native `<dialog>.showModal()`, `AbortController`, `fetch()`, Web Speech API)

---

## Commands

```bash
# Install dependencies
bun install

# Build production static bundle -> dist/
bun run build

# Local dev server with auto-rebuild
bun run dev

# Preview production dist/ build locally
bun run preview

# Run all unit & component tests
bun test

# Run focused voice tests
bun test tests/voice-settings.test.ts tests/gemini-client.test.ts tests/speech-capture.test.ts

# Run tests with coverage
bun test --coverage

# Type-check TypeScript
bun run typecheck
```

---

## Project Structure

```text
src/
├── state/
│   ├── types.ts                      # Extend AddManyResult/types if needed for targeted group adds
│   └── shopping-store.ts             # Add optional targetGroup ('now' | 'later') support on addItem/addItems
├── voice/
│   ├── types.ts                      # VoiceState, ExtractedVoiceItem, VoiceSettingsV1, VoiceErrorCode
│   ├── voice-settings-store.ts       # Pure localStorage adapter for shopping-list:voice-settings:v1
│   ├── speech-capture.ts             # Thin testable wrapper around Web Speech API (en-GB, interim/final, cancel)
│   └── gemini-client.ts              # Gemini REST prompt, structured schema, fetch/timeout/abort, response parser
├── components/
│   ├── app-shell.ts                  # Add header Settings icon button + <voice-settings-dialog>
│   ├── shopping-list-view.ts         # Add voice mic button + inline listening/processing status strip
│   ├── voice-settings-dialog.ts      # Native <dialog> modal for managing personal Gemini API key
│   └── feedback.ts                   # Extend toast formatters for voice adds & voice errors
tests/
├── shopping-store.test.ts            # Add tests for targetGroup: 'later' add & non-demotion rules
├── voice-settings.test.ts            # Key save, load, trim, clear, corrupt JSON recovery
├── gemini-client.test.ts             # Request headers/schema, parsing, self-correction/meal shape, error mapping, abort
└── speech-capture.test.ts            # Mocked SpeechRecognition lifecycle, interim updates, cancel, mic error mapping
docs/
└── voice-input/
    ├── 1_intent.md                   # Confirmed Statement of Intent
    ├── 2_spec.md                     # This specification
    ├── 3_plan.md                     # Implementation plan (next phase)
    └── 4_todo.md                     # Ordered task breakdown (next phase)
```

---

## Data Model

```ts
export type VoiceStatus = 'idle' | 'listening' | 'processing';

export interface VoiceSettingsV1 {
  version: 1;
  geminiApiKey: string;
}

export interface ExtractedVoiceItem {
  name: string;
  group: ActiveGroup; // 'now' | 'later'
}

export type VoiceErrorCode =
  | 'unsupported'
  | 'offline'
  | 'missing-key'
  | 'mic-denied'
  | 'no-speech'
  | 'invalid-key'
  | 'rate-limited'
  | 'network'
  | 'timeout'
  | 'aborted'
  | 'parse-error';
```

---

## Code Style

Follows existing repository conventions:
- **Lit 3 + strict TypeScript** with native ECMAScript `#` private fields/methods (`protected` only for `@state()` fields).
- **Pure, injectable side effects:** `VoiceSettingsStore` accepts `StorageLike`; `parseSpokenItems` accepts an optional `fetchImpl` and `AbortSignal`; `SpeechCapture` accepts a recognition constructor override so every module is 100% unit-testable under `bun test` without a real microphone or network.
- **No secrets in logs or URLs:** Pass API keys strictly via `x-goog-api-key` header and never interpolate keys into console output or error messages.

```ts
export interface GeminiParseOptions {
  apiKey: string;
  transcript: string;
  existingItems: string[];
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

export async function extractItemsWithGemini(
  options: GeminiParseOptions,
): Promise<ExtractedVoiceItem[]> {
  const fetchFn = options.fetchImpl ?? fetch;
  const response = await fetchFn(GEMINI_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': options.apiKey,
    },
    body: JSON.stringify(buildGeminiRequestBody(options.transcript, options.existingItems)),
    signal: options.signal,
  });
  // Map HTTP status codes to typed VoiceErrorCode and validate JSON schema output...
}
```

---

## Testing Strategy

- **Unit tests (`bun test`):**
  - `tests/voice-settings.test.ts`: Save, load, trim, clear key, missing/corrupt JSON recovery, storage write-error tolerance.
  - `tests/gemini-client.test.ts`: Verifies `x-goog-api-key` header (not query param), structured JSON schema payload, clean extraction of valid items, stripping blanks/duplicates, defaulting unknown groups to `'now'`, mapping `401`/`403`/`429`/network/timeout/abort/malformed-JSON errors to typed `VoiceErrorCode`.
  - `tests/speech-capture.test.ts`: Verifies `en-GB` single-shot config, interim transcript callbacks, final transcript resolution, early stop, cancel/abort, unsupported browser detection, and `not-allowed` / `no-speech` error mapping using a fake `SpeechRecognition` class.
  - `tests/shopping-store.test.ts`: Covers adding directly to `'later'` (new item lands in **Later**; existing **Now**/**Later**/**Done** item is skipped and never demoted) plus batch add with mixed `'now'`/`'later'` targets.
  - `tests/components.test.ts`: Covers voice batch toast formatting (1–3 named items, larger counts, empty result) and error toast messages.
- **Build & Browser Verification:**
  - `bun run typecheck`, `bun test`, and `bun run build` must all pass cleanly.
  - Manual/DevTools verification on `bun run preview` in mobile viewport (`390×844`):
    - Tapping mic without a saved key opens Settings `<dialog>` cleanly.
    - Saving, revealing, and removing an API key persists across reload in `localStorage` without altering `shopping-list:v1`.
    - Offline mode disables voice gracefully with a warning toast while all existing shopping/recipe features continue working offline.
    - Zero console errors.

---

## Boundaries

- **Always:**
  - Run `bun test`, `bun run typecheck`, and `bun run build` before finishing any task.
  - Keep all new UI dark-mode-only with `44px × 44px` minimum touch targets.
  - Send the Gemini API key strictly in the `x-goog-api-key` header, never in URL query strings, error messages, or logs.
  - Keep voice settings storage (`shopping-list:voice-settings:v1`) isolated from `shopping-list:v1`.
- **Ask first:**
  - Adding any new runtime npm dependency (e.g., `@google/genai` SDK instead of native `fetch()`).
  - Changing the default Gemini model away from `gemini-3.8-flash` or changing `shopping-list:v1`.
  - Sending raw recorded audio blobs instead of Web Speech API transcripts.
- **Never:**
  - Commit any real or personal API key to the repository or bundle one into `dist/`.
  - Introduce a backend server, proxy, or paid service.
  - Break offline caching or offline shopping-list/recipe usage.
  - Add a pre-add confirmation popup, TTS spoken replies, or non-add voice commands in V1.

---

## Success Criteria

- [x] A microphone button in `<shopping-list-view>` (`≥48×48px`) lets you tap once and speak naturally in English (`en-GB`), showing live interim feedback and a Cancel button while listening.
- [x] Tapping the microphone without a saved API key opens the dark-mode Settings `<dialog>` to paste and save your Google AI Studio Gemini key into `localStorage` (with Show/Hide and Remove controls).
- [x] Spoken input is sent to `gemini-3.8-flash` with `x-goog-api-key` header and structured JSON schema output, resolving natural multi-item phrasing, rambling self-corrections, and meal ingredient inference into plain item names (no quantities/units).
- [x] Extracted items are added **directly** to `ShoppingStore` with zero confirmation popup, honoring existing deduplication (**Now**/**Done** skipped; **Later → Now** promoted when added to **Now**; explicit `"later"` items added to **Later** without demoting **Now** items), followed by a concise toast summary.
- [x] Offline state, missing mic permission, silence, invalid key, rate limits, and timeouts fail gracefully with clear toast feedback and zero broken UI state.
- [x] Existing offline PWA behavior (Shopping CRUD, touch drag-and-drop, Cooking recipes, Service Worker offline reload) remains completely unaffected.
- [x] `bun test`, `bun run typecheck`, and `bun run build` pass cleanly with zero added runtime dependencies.

---

## Out of Scope (Deferred)

- **Offline-only voice / in-browser downloaded AI models (WebLLM / Transformers.js / Whisper WASM):** Deferred because mobile Chrome lacks built-in Gemini Nano and downloading 400 MB–2 GB models hurts PWA size and phone RAM.
- **Spoken / TTS replies from the app:** Explicitly not wanted; toast + live list updates are sufficient.
- **Voice commands for ticking, deleting, reordering, or managing recipes:** V1 voice is strictly for adding items.
- **Pre-add review / confirmation popup:** Explicitly skipped in favor of instant direct-add (delete unwanted items later).
- **Direct audio upload (`MediaRecorder` → Gemini multimodal audio):** Deferred; Web Speech API gives instant auto-stop on silence, live interim text, and tiny text payloads.
- **Non-English languages / language switcher:** English (`en-GB`) only in V1.
- **Undo button inside the voice toast:** Deferred to keep V1 toast chrome minimal (items can already be deleted with one tap on the row).

---

## Open Questions

None — all V1 decisions are resolved (Web Speech API `en-GB` → Gemini text, and explicit `"for later"` routing supported alongside default **Now**).
