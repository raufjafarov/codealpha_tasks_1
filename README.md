# Parallel Pages · CodeAlpha Language Translator

A static translation workbench for CodeAlpha AI Internship Task 1. It runs in the browser without an account, backend or API key. This is an experimental, noncommercial project: translation quality and supported hardware vary.

## Run locally

Use a Node version supported by the pinned Vite release, then run:

```sh
npm ci
npm run dev
```

`npm run typecheck` checks TypeScript; `npm run build` produces `dist`; `npm run preview` serves that build. GitHub Pages uses `/CodeAlpha_LanguageTranslator/` as the project base path. See [TEST_REPORT.md](TEST_REPORT.md) for executed checks and any blockers.

## Features and architecture

The application is organized around a semantic two-editor interface and provider adapters. A dedicated worker handles on-device neural inference and text processing; browser-provided AI uses asynchronous window APIs where available. Translation progress and the engine used are shown to the user. Model files are downloaded from their upstream host rather than committed to the repository.

The neural provider is [Transformers.js](https://huggingface.co/docs/transformers.js/) with [Xenova/nllb-200-distilled-600M](https://huggingface.co/Xenova/nllb-200-distilled-600M), with WebGPU attempted where compatible and WASM fallback. Auto uses a ready model, otherwise a ready browser Translator, otherwise keyless [MyMemory](https://mymemory.translated.net/doc/spec.php) while NLLB loads independently. MyMemory receives 450-byte chunks with paragraph/subtitle separators retained; provider quota still limits full documents. Cancel model download and Retry model control loading separately from translation.

Live translate is on by default and waits 600 ms after typing; edits abort previous requests. Long inputs show an explicitly labelled preview of the first paragraph (up to 600 codepoints); Translate processes the complete text. Uncertain detection uses the best available guess and leaves the source selector editable. Errors provide Retry translation. Cancel and Resume retain provider-specific completed chunks in IndexedDB when storage is available.

Word definitions use the English [Free Dictionary API](https://dictionaryapi.dev/); empty entries, missing examples or synonyms, and unsupported languages are normal outcomes. Speech uses voices supplied by the browser/operating system, so language and offline voice coverage vary. Extractive summaries select existing sentences rather than inventing new text. No tone control is claimed.

## Limits and privacy

- NLLB is a research model under [CC-BY-NC-4.0](https://huggingface.co/facebook/nllb-200-distilled-600M). Its training inputs were at most 512 tokens; chunking does not provide full document context or guarantee idioms, names, numbers or formatting.
- The q8 model export is approximately 895 MB before runtime/tokenizer assets. First load, storage needs and inference can be impractical on low-memory devices. Browser caches may be evicted.
- “No app word cap” does not mean unlimited RAM, time, disk or provider quota. A real 20,000-word run requires separate measured evidence.
- On-device text processing stays on the device; network translation and dictionary lookups send text/words to their respective services. Avoid entering sensitive text into an online provider.
- Optional browser AI, reliable detection for short/mixed text, voices, dictionary coverage and offline readiness are not universal. Unsupported states must remain visible.
- Context overlap and exact sentence alignment are not guaranteed. See the test report for the implemented behavior and unresolved requirements.

## Verification and demo

[TEST_REPORT.md](TEST_REPORT.md) maps checks to the internship requirements and distinguishes passed, limited and unverified checks. [DEMO_SCRIPT.md](DEMO_SCRIPT.md) contains a short demonstration outline; [LINKEDIN_CAPTION.md](LINKEDIN_CAPTION.md) is a draft for the author to post. No LinkedIn post or internship submission is automated.

Screenshots and recordings are generated from a working application during verification; absent artifacts are not evidence of success. The actual CodeAlpha PDF was not available during planning, so the compliance mapping uses the supplied requirements transcription.

## Third-party acknowledgements

NLLB model: Meta/Xenova, CC-BY-NC-4.0. Transformers.js, browser AI APIs and API services retain their own licenses/terms. Font choices are Newsreader and Manrope from the Google Fonts OFL collection; font license files accompany the self-hosted assets in public/. No model weights are included in this repository.

## Published app and evidence

[Live translator](https://raufjafarov.github.io/CodeAlpha_LanguageTranslator/) · [Source repository](https://github.com/raufjafarov/CodeAlpha_LanguageTranslator)

![Desktop workbench](artifacts/desktop.png)

![Mobile workbench](artifacts/mobile.png)

Implemented extras include TXT/MD/SRT import (Markdown handled as plain text), copy, TXT download, IndexedDB history and job checkpoints, keyboard shortcuts, light/dark themes, and paginated chunk correspondence. The summary fallback uses sparse word-frequency sentence ranking, not a full TextRank graph. Context overlap is disabled to avoid unverified output deduplication. Dictionary coverage is English only.

Run `npm test` for browser checks, `npm run record:demo` for the recording scenario, and `npm run audit:a11y` for Lighthouse with the preview server running. Install Chromium first with `npx playwright install chromium`. Tests distinguish fixture behavior from real provider checks; the long-input editing test alone does not prove a 20,000-word translation.

For the real neural benchmark, run `npm run dev -- --host 127.0.0.1 --port 5175` in one terminal, then `npm run test:long` in another. It downloads the pinned model and runs actual WASM/WebGPU inference; allow substantial time, disk and RAM. `APP_URL` overrides the development-server address. A diagnostic `MODEL_LOCAL=1` mode expects exact pinned files under `artifacts/model/` and streams them locally; its results must be labelled as local transport rather than proof of a successful browser CDN download. The report discloses repeated-segment memoization and missing memory measurements.

[Real API demo recording](artifacts/demo.webm) · [Word explorer screenshot](artifacts/dictionary.png) · [Lighthouse report](artifacts/lighthouse.report.html)
