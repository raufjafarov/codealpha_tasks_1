# Parallel Pages · Language Translator

### Across languages. Alongside your meaning.

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.4-646CFF?logo=vite&logoColor=white)
![Browser AI](https://img.shields.io/badge/AI-NLLB--200-245D4B)
![Static application](https://img.shields.io/badge/Architecture-Browser%20only-202A27)
![CodeAlpha](https://img.shields.io/badge/CodeAlpha-Task%201-E9D59B)

**Part of the CodeAlpha AI Internship (Task 1) by Rauf Jafarov**

[Explore the source](https://github.com/raufjafarov/codealpha_tasks_1) · [Verification report](TEST_REPORT.md#bug-fix) · [Demo recording](artifacts/demo.webm)

![Parallel Pages translation workbench](artifacts/bug-live-pages.png)

## Overview

Parallel Pages is a browser-based translation workbench with a two-page editor: your source on one side, its translation on the other. It combines on-device neural translation with optional browser AI and a keyless online fallback, showing which provider produced the result.

The application is static: no backend, account, API key, or required provider configuration. Its paper-inspired interface includes light and dark themes, keyboard controls, progress feedback, and tools for reading and exploring text.

## Key features

- 🌍 **Searchable language selection** — NLLB language codes, English/native labels, script variants, and advisory automatic detection with visible uncertainty.
- ⚡ **Live translation** — enabled by default, with a 600 ms debounce and cancellation of replaced requests. Long inputs get an explicit first-paragraph preview; Translate processes the full text.
- 🧠 **Flexible engines** — Auto uses a ready NLLB model, then an available browser Translator pack, then MyMemory while the local model loads independently. Manual engine selection is also available.
- 📥 **Visible model loading** — reported download/cache MB and percentages, separate download cancellation, and a Retry model action.
- ⏯️ **Cancel and resume** — provider-specific completed chunks and translation history stored in IndexedDB when browser storage is available.
- 📄 **Text and file workflows** — write, paste, open, or drop TXT, MD, and SRT files; copy results or download a TXT file. Markdown is treated as plain text; structural chunking preserves subtitle timestamps and paragraph separators.
- 🔊 **Read aloud** — source and translation speech, adjustable speed, and stop controls using available browser/system voices.
- 📚 **Word exploration** — English definitions, examples, synonyms, selection-based replacement, and undo through the Free Dictionary API.
- ✂️ **Summaries and segment review** — extractive summaries with three length choices, optional browser summarization, target-summary translation, and paginated source/translation chunk correspondence.
- 🎨 **Comfortable reading** — responsive editors, light/dark themes, focus indicators, reduced-motion styling, and translation/cancellation shortcuts.

## Architecture

The UI coordinates asynchronous provider adapters. Dedicated Web Workers handle language ranking, text chunking, extractive summarization, and NLLB inference. Browser-provided AI APIs run through asynchronous main-window adapters.

```mermaid
flowchart TD
    User[Text input or TXT / MD / SRT file] --> UI[Two-editor interface]
    UI --> Coordinator[Translation coordinator]
    Coordinator --> Detect[Advisory language detection]
    Detect --> Worker[Web Workers]
    Detect --> NativeDetect[Browser Language Detector when available]
    Coordinator --> Auto{Auto provider selection}
    Auto -->|Model ready| NLLB[NLLB-200 via Transformers.js]
    Auto -->|Otherwise, pack available| Browser[Browser Translator API]
    Auto -->|Otherwise| API[MyMemory online API]
    NLLB --> Worker
    Worker --> Runtime[WebGPU or WASM]
    API --> Chunks[Worker-generated UTF-8 bounded chunks]
    Coordinator --> Output[Translation, provider and progress]
    Output --> Storage[IndexedDB history and checkpoints]
    UI --> Tools[Speech, summaries and word exploration]
    Tools --> Dictionary[English Free Dictionary API]
    Cache[Browser Cache API and service worker] -.-> UI
    Cache -.-> NLLB
```

**Auto keeps translation independent of model downloading.** Online requests use chunks of at most 450 UTF-8 bytes, retaining structural separators. Matching completed chunks can be restored on resume; stale request results are ignored.

## Tech stack

| Layer | Implementation |
| --- | --- |
| Interface | Semantic HTML, CSS, TypeScript 5.9; no UI framework |
| Development and bundling | Vite 8.4.2 |
| Neural inference | Transformers.js 3.8.1, ONNX runtime, WebGPU/WASM |
| Model | Xenova/nllb-200-distilled-600M, q8; pinned revision in `src/languages.ts` |
| Language detection | franc-all 7.2.0; optional browser Language Detector |
| Translation services | MyMemory; optional browser Translator |
| Text tools | Web Speech API, Free Dictionary API, extractive summary worker; optional browser Summarizer |
| Persistence and caching | IndexedDB, Cache API, service worker |
| Typography | Self-hosted Newsreader and Manrope font assets |
| Verification tooling | Playwright, axe-core, Lighthouse |
| Deployment | Static GitHub Pages workflow |

## Project structure

```text
codealpha_tasks_1/
├── .github/workflows/pages.yml  # GitHub Pages deployment
├── src/
│   ├── main.ts                 # Interface, events and text tools
│   ├── translation.ts          # Provider coordination and cancellation
│   ├── worker.ts               # Inference, detection, chunking and summaries
│   ├── languages.ts            # Language mappings and pinned model revision
│   ├── style.css               # Layout, themes and responsive styling
│   └── vite-env.d.ts           # Vite type declarations
├── public/
│   ├── sw.js                   # Same-origin app asset caching
│   ├── Newsreader-LICENSE.txt
│   └── Manrope-LICENSE.txt
├── tests/
│   ├── app.spec.ts             # Interface and tool scenarios
│   ├── bug-fix.spec.ts         # Translation regression scenarios
│   └── playwright.config.ts
├── scripts/
│   ├── benchmark.mjs           # Neural benchmark
│   └── reproduce-bug.mjs       # Translation diagnostics
├── artifacts/                  # Screenshots, recordings and evidence
├── index.html
├── package.json
├── package-lock.json
├── tsconfig.json
├── vite.config.ts
├── TEST_REPORT.md
└── README.md
```

## Installation

Use **Node.js 24**, matching the repository's deployment workflow, and npm.

```bash
git clone https://github.com/raufjafarov/codealpha_tasks_1.git
cd codealpha_tasks_1
npm ci
npm run dev -- --host 127.0.0.1
```

Open the HTTP URL printed by Vite, including the configured `/CodeAlpha_LanguageTranslator/` base path. Serve the application over HTTP rather than opening `index.html` with `file://`.

> The repository was renamed, but `vite.config.ts` currently retains `/CodeAlpha_LanguageTranslator/` as its asset base. Hosting beneath the new repository path requires a corresponding deployment/base-path configuration change; this README does not change that configuration.

On PowerShell, use `npm.cmd` if execution policy prevents running `npm.ps1`.

## Usage

1. **Choose your languages.** Select a source or Auto-detect, then a target. Uncertain detection shows its guess; you can change the source without losing your text.
2. **Enter your text.** Type, paste, or import a supported file. Live translate starts after typing stops. For long text, press **Translate** to process everything beyond the preview.
3. **Choose an engine when needed.** Leave **Auto** selected for fallback behavior, or explicitly select on-device, MyMemory, or browser translation.
4. **Manage work in progress.** Watch provider/progress feedback, cancel a request, resume matching completed chunks, or retry a visible error. Model download controls operate separately.
5. **Use the result.** Copy it, download it, listen with an available voice, inspect segment pairs, or explore an English word. Summarization is available in the text tools.

| Shortcut | Action |
| --- | --- |
| Ctrl / Cmd + Enter | Translate |
| Escape | Cancel an active translation |

For a production build and local preview:

```bash
npm run build
npm run preview -- --host 127.0.0.1
```

These are usage instructions; see [TEST_REPORT.md](TEST_REPORT.md) for the checks already recorded in the repository, including real-provider evidence and fixture-based adapter tests.

## Limits, privacy and attribution

- **Translation is experimental.** Names, idioms, formatting, and document-wide meaning require review. Segment correspondence is not exact word alignment.
- **Local inference is resource-intensive.** The q8 model is approximately 895 MB before tokenizer/runtime assets. Downloads, speed, and memory use depend on the device. Cache persistence and full neural offline readiness are not guaranteed.
- **Online fallback sends text to MyMemory.** Provider quotas and language-pair availability apply. Dictionary queries are sent to the Free Dictionary API; browser/system speech may require a network connection depending on the voice.
- **Browser capabilities vary.** Native AI APIs, speech voices, and reliable detection of short or mixed-language text are not universally available. Dictionary coverage here is English only.
- **Local history is browser-managed.** History/checkpoint storage can fail or be cleared; use Clear history to remove stored records in the application.
- **Model and font terms apply.** NLLB is an experimental noncommercial model under CC-BY-NC-4.0. Newsreader and Manrope license notices are included in `public/`. Model weights are not committed to this repository.

[Verification report](TEST_REPORT.md) · [Demo outline](DEMO_SCRIPT.md) · [Real API recording](artifacts/demo.webm)

---

Part of the CodeAlpha AI Internship (Task 1) by Rauf Jafarov
