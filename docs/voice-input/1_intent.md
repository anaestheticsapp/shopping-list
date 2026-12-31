# Confirmed Intent: Voice Input for Shopping List

- **Outcome:** A one-tap voice button in the shopping-list PWA that listens to natural English speech, uses Gemini (via your personal API key) to understand it, and directly adds the extracted grocery items to your list.
- **User:** Personal use on your Android phone (Chrome PWA) while standing in the kitchen checking the fridge or deciding what to cook.
- **Why now:** Typing missing groceries one by one in the kitchen is slow—you want to press a button and speak naturally instead of typing.
- **Success:** Press the voice button, say anything from *"I still need meat, cheese, and pasta"* to rambling self-corrections or meal ideas (*"I'm making tacos, add what I need"*), and the plain-name items land straight onto your list (following existing deduplication and no-units rules) with no confirmation popup—you'll just delete any extras later.
- **Constraint:** Static GitHub Pages PWA with zero backend and no paid service; uses your own free-tier Gemini API key from Google AI Studio stored only in `localStorage` on your phone (never committed to GitHub); English only; voice requires an internet connection while the rest of the app remains offline-first.
- **Out of scope:** Offline-only voice or downloaded in-browser AI models, spoken/TTS replies from the app, voice commands to tick/delete/reorder items or open recipes, a pre-add confirmation/review popup, non-English languages, and any backend or key syncing.
