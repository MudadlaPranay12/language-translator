# Language Translator — JARVIS HUD

A single-page, vanilla-JS translation app with speech input/output, OCR-from-image
input, translation history, and a heavily themed "Iron Man HUD" visual identity.

## Features

- Text translation with debounced auto-translate as you type
- Voice input (Web Speech API `SpeechRecognition`) and voice output (`SpeechSynthesis`)
- Translate text extracted from an uploaded image (Tesseract.js OCR)
- Translation history with search, restore, and delete (persisted to `localStorage`)
- 5 visual themes + light/dark mode
- Quick-action chips offering simplified/rephrased variants of the output
- Live word/character/reading-time stats, original-vs-translated comparison panel
- Accessible: `aria-live` regions, keyboard-operable custom dropdowns, `prefers-reduced-motion` support

## Project structure

```
index.html              Markup only
css/
  styles.css             All styles, theme tokens as CSS variables
js/
  config.js              Constants, AppState, language tables
  dom.js                 Single DOM lookup cache
  sound-kit.js           WebAudio sound effects
  ui-controller.js        Toasts, dropdown logic, loading states
  storage-manager.js      localStorage history persistence
  translation-engine.js   Fetch + typewriter streaming + quick actions
  speech-engine.js        Speech-to-text / text-to-speech
  effects-engine.js       Particle background + theme switching
  ocr-loader.js           Tesseract.js image-to-text
  main.js                 DOMContentLoaded bootstrap + event wiring
```

Module load order in `index.html` matters: `config.js` → `dom.js` → `sound-kit.js`
→ `ui-controller.js` → `storage-manager.js` → `translation-engine.js` →
`speech-engine.js` → `effects-engine.js` → `ocr-loader.js` → `main.js` (last,
since it wires up events and needs every other module already defined).

## Known limitations (read before treating this as production-ready)

- **Translation API**: uses `translate.googleapis.com/translate_a/single`, an
  *unofficial, undocumented* endpoint with no API key, no SLA, and no rate-limit
  guarantee. It's fine for a demo but should be swapped for a real provider
  (Google Cloud Translation API, DeepL, or a self-hosted LibreTranslate instance)
  behind a small backend proxy before any real deployment — a proxy is required
  anyway so a paid API key is never exposed client-side.
- **OCR language coverage**: the Tesseract worker now loads the language pack
  matching the selected source language (see `TESSERACT_LANG_MAP` in
  `config.js`), but only for the 12 languages in `LANGUAGES`. "Auto Detect"
  falls back to English OCR with a toast notice, since OCR needs to know the
  script in advance.
- **Quick-action chips** (`generateQuickActions` in `translation-engine.js`)
  are simple string-manipulation heuristics — truncation, punctuation swaps,
  word-slicing — not an LLM or NLP call. They're intentionally *not* called
  "AI suggestions" anywhere in the code or UI for that reason.
- **No automated tests yet.** Good candidates to add: `TranslationEngine.updateStats`,
  the debounce timing in `main.js`, and `StorageManager.save`'s de-duplication logic.

## Fixes applied in this pass

1. **Cancel race condition**: canceling a translation only aborted the network
   request, not the typewriter `setTimeout` loop. If you canceled mid-stream,
   leftover characters from an already-resolved fetch could still type
   themselves into the output box. Fixed via `TranslationEngine.cancelPending()`,
   which clears both the `AbortController` and `streamTimeoutId`, and bumps
   `lastRequestId` so any in-flight callback becomes a no-op.
2. **OCR language mismatch**: OCR always used the English Tesseract pack
   regardless of the selected source language. Now it loads the pack that
   matches `AppState.src` (see `TESSERACT_LANG_MAP`), recreating the worker
   only when the language actually changes.
3. **Inline `onclick` + `innerHTML` mixing**: the error-retry button and the
   language-correction banner were built with `innerHTML` strings containing
   an inline `onclick="..."` attribute. Rebuilt with `createElement` +
   `addEventListener` for consistency with the rest of the codebase.
4. **Misleading naming**: `generateAISuggestions` renamed to
   `generateQuickActions` — there's no AI/ML involved, just string heuristics,
   and the old name overstated the feature.
5. **Stale suggestion chips**: restoring a translation from history now also
   regenerates quick-action chips for that entry, instead of leaving chips
   from whatever was on screen before.
6. **File structure**: split a single ~1700-line HTML file into HTML/CSS/JS
   with one module per concern, matching the singleton-module pattern that
   was already implicit in the original code (`TranslationEngine`,
   `SpeechEngine`, etc.) but buried in one file.

## Local development

No build step. Serve the folder with any static file server, e.g.:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.
