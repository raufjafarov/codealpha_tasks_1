# Language Translation Tool — Phase 1 plan

Planning date: 2026-12-10, Asia/Baku. Only planning files exist; nothing is implemented, benchmarked or deployed. Phase 1 ends here until `continue`. The empty workspace contains no CodeAlpha PDF; the compliance checklist below reflects the supplied transcription, not independent PDF verification.

## Product and delivery decisions

Build a static, experimental noncommercial translation workbench using Vite + TypeScript and semantic DOM/CSS, with no server, keys, signup or mandatory setup. Pin compatible versions after checking package engines in S1. Repository: **CodeAlpha_LanguageTranslator**. Keep weights on their upstream host, not GitHub; bundle application/runtime assets for offline caching. No Sites hosting is needed: the requested target is GitHub Pages.

Deadline order: basic usable UI and short-text translation first within S3, then on-device inference and resumable long jobs before closing S3; enhancements follow S4–S8. A partial MVP is a checkpoint, not completion of the specification. If a gate cannot pass, record the concrete blocker and continue independent work without marking it passed.

## Design concept — exactly ten lines
1. “Parallel Pages”: a bilingual proofreader’s spread, with two text columns joined by a narrow sentence-registration gutter rather than dashboard cards.
2. Light palette: paper #F6F2E9, ink #202A27, muted ink #56605A, translation green #245D4B, selection #E9D59B, rule #D3CEC2; verify contrast before release.
3. Dark palette: paper #171D1A, ink #F1EEE5, muted ink #B4BEB6, green #9FCDB4, selection #68552D, rule #46524A; do not use color alone for state.
4. Typography: self-host OFL Newsreader for reading text and Manrope for controls, with system script fallbacks for unsupported glyphs; preserve font license files.
5. Layout: a compact language masthead, generous editable spread, persistent progress rail and quiet engine colophon; on narrow screens use input/output tabs retaining caret and scroll.
6. Interaction: hover or focus a sentence to connect its counterpart through the gutter; selecting a word opens a dictionary bottom sheet with keyboard replacement and undo.
7. Transition one: language swap crossfades column labels in 140 ms while focus stays anchored; never animate a large text-layout swap.
8. Transition two: completed chunks reveal with a 160 ms opacity change; transition three: dictionary sheet rises 12 px over 180 ms with focus restoration; reduced motion makes all immediate.
9. Hover one: sentence underline and matching gutter tick; hover two: language control gains an ink border; both have equal keyboard-focus states.
10. Hover three: synonym reveals a replacement preview without changing text; all controls >=44 px, visible focus, screen-reader labels, light/dark themes, no gradients/glass/neon/emoji/card grids/stock hero.

## Verified engine decisions and sources

Evidence below is documentation verification on the planning date, not proof of execution in this environment. Recheck changing limits at integration; pin the tested model revision and package version.

| Component | Evidence and decision | Integration gate |
|---|---|---|
| Neural primary | `Xenova/nllb-200-distilled-600M` provides ONNX translation with explicit source/target codes. Build language options from the model code list; “200” branding is not a guarantee of 200 distinct picker languages. [Model](https://huggingface.co/Xenova/nllb-200-distilled-600M) | Verify tokenizer codes, browser inference and source/target mapping; no invented model ID. |
| License/context | Original NLLB is CC-BY-NC-4.0, research-oriented, not intended for production/document translation; training inputs did not exceed 512 tokens. Treat this as a noncommercial demo and keep each model input within that budget. [Original card](https://huggingface.co/facebook/nllb-200-distilled-600M) | License/attribution in README; quality tests must include idioms and document boundaries. |
| Download | Listed q8 encoder ~419 MB plus merged decoder ~476 MB, approximately 895 MB before runtime/tokenizer; q4 files in this export are larger. This is not a small first-use download. [Files](https://huggingface.co/Xenova/nllb-200-distilled-600M/tree/main/onnx) | Measure actual fetched files, bytes, startup and peak memory; show honest size/progress, retry and cancel. |
| Runtime | Transformers.js supports WASM and WebGPU; the model/backend/dtype combination still needs testing. Stable documentation examined was v3.8.1; confirm compatibility before pinning. [Runtime](https://huggingface.co/docs/transformers.js/index), [pipelines](https://huggingface.co/docs/transformers.js/v3.8.1/api/pipelines) | Try verified WebGPU configuration, then q8 WASM; distinguish load progress from translated chunks. |
| Cache/threads | Model cache is supported; app/runtime caching is separate. WASM multithreading requires cross-origin isolation; design a single-thread WASM worker baseline without special hosting headers. [Cache](https://huggingface.co/docs/transformers.js/v3.8.1/api/env), [ONNX flags](https://onnxruntime.ai/docs/tutorials/web/env-flags-and-session-options.html) | Offline reload and worker startup must pass on actual Pages path; no assumption of multithread acceleration. |
| Browser Translator | Feature-detect `Translator`, check pair availability and initialize/download from user activation. Chrome documentation describes desktop support, limited language pairs and no Web Worker access. [Guide](https://developer.chrome.com/docs/ai/translator-api) | Async main-window adapter; test absent API, unsupported pair and download failure, not merely property presence. |
| Auto-detect | Browser `LanguageDetector` returns ranked confidence, has limited language coverage and is unreliable for short samples; not available in workers. [Guide](https://developer.chrome.com/docs/ai/language-detection) | Uncertain/mixed samples must display uncertainty and allow correction, not silently guess. |
| Offline detector | `franc-all` is browser-compatible; outputs ISO 639-3 rankings/distances, not calibrated confidence. Map supported languages plus script to NLLB codes explicitly. [franc](https://github.com/wooorm/franc) | Test short, mixed-script and ambiguous languages; never label normalized distance as probability. |
| Summary | Use browser `Summarizer` only after availability/language/hardware checks and download initialization. Short/medium/long are supported; hardware and storage requirements exclude many devices. [Guide](https://developer.chrome.com/docs/ai/summarizer-api) | Default fallback is worker-based TextRank-style extraction, labelled “Extractive summary”; no second large neural model. |
| Storage | IndexedDB/cache quotas and eviction vary; persistence is not guaranteed. [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) | Handle quota failures, corrupted checkpoints and evicted models; cached does not mean permanently available. |

## Keyless services and speech: evidence and remaining verification

| Service | Decision and source | Required live check |
|---|---|---|
| MyMemory | Candidate GET `https://api.mymemory.translated.net/get?q=...&langpair=en%7Ces`. Reported limits: 500 UTF-8 bytes/request and 5,000 anonymous characters/day. Official [specification](https://mymemory.translated.net/doc/spec.php) and [limits](https://mymemory.translated.net/doc/usagelimits.php) were inaccessible in this session; these figures are provisionally corroborated by a [recent independent browser test](https://cors.dev/guides/free-translation-api), not freshly verified official facts. No email/key required for the proposed anonymous tier. | Recheck official limits and actual browser GET/CORS in S3a. Count UTF-8 bytes, handle quota response and avoid transmitting long jobs. If unavailable, document API-compliance blocker instead of faking success. |
| dictionaryapi.dev | Primary English word source: `https://api.dictionaryapi.dev/api/v2/entries/en/<encoded-word>`. Official examples include definitions, part of speech, examples and synonyms; fields may be absent. [Docs](https://dictionaryapi.dev/) | Fetch from local and deployed browser origins; test success, missing word, throttling and missing fields. No claim of multilingual coverage. |
| Datamuse | Official docs announce mandatory API keys from **2027-02-01**. Do not make it a durable default; optional adapter only while verified keyless. [Docs](https://www.datamuse.com/api/) | If included, test live `rel_syn` English query/CORS and disable cleanly at key requirement; no user key prompt. |
| Wiktionary | Candidate `https://en.wiktionary.org/api/rest_v1/page/definition/<encoded-word>` is experimental; multilingual returned entries are not a universal language-edition API. [REST docs](https://www.mediawiki.org/wiki/Wikimedia_REST_API), [CORS documentation](https://www.mediawiki.org/wiki/Manual:CORS) | Verify route, response language keys and browser CORS before enabling; filter by selected language, sanitize any markup, retain attribution/license links; otherwise show no data. |
| Web Speech | `speechSynthesis.getVoices()` supplies device voices; listen for `voiceschanged`. Set an app speed range of 0.5–2 while respecting engine behavior; no guaranteed voice for every language. [Voices](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/getVoices), [rate](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/rate) | Test actual matching voice, empty list, remote/local status, queued utterances, errors and cancel. Missing voice must be visible; model cache does not cache speech services. |

Runtime evidence: four service GET probes carrying an Origin header failed DNS in the restricted shell; web endpoint opens also did not establish live availability. No successful response/CORS claim is made. Header documentation or a third-party test is not a substitute for a real browser fetch from the app origin.

## Architecture and fidelity contract

- Providers expose availability/capabilities, load(progress), translate(segment, options), cancellation and disposal. Result includes engine/model/revision, source/target, chunk IDs, warnings and timing. Keep pure segmentation and provider state independent of DOM.
- Default fallback order: NLLB WebGPU -> NLLB WASM -> supported browser Translator -> MyMemory for eligible short online jobs. Never send a long document to a quota-limited API by splitting around its daily limit. Do not repeat failing providers indefinitely. Show engine changes per segment and in the job summary.
- Before Translate, show that the online fallback sends text to MyMemory, and provide an offline-only setting; no account or credential prompt. On-device-only selection forbids online fallback. Offline state disables network dictionaries and remote voices honestly.
- Worker tokenizes and splits at paragraph/sentence boundaries, then token-bounded splits for an overlong sentence. Budget includes special tokens and any overlap. Preserve source offsets, separator records and stable segment IDs; never silently truncate.
- Context overlap is a quality experiment, not a solved guarantee: carry a bounded adjacent sentence and retain only uniquely aligned output for the owning segment. Translation reorders words, so character trimming is forbidden. Test repeated sentences, punctuation and reordered clauses; if alignment is ambiguous, rerun without overlap and report the limitation. Do not claim full document context.
- Store jobs/checkpoints in IndexedDB with input hash, language pair, segmentation version, provider/model revision and completed segments. Commit each completed segment atomically. Cancel aborts network work, invalidates job IDs and terminates an unresponsive inference worker; resume reinitializes and restarts the incomplete segment only.
- Progress separates download bytes (or explicitly indeterminate progress) from completed source segments/tokens. Throttle UI updates, virtualize long output, retain editor focus and scroll, and avoid quadratic all-document processing.
- Preserve paragraph delimiters and SRT cue numbers/timestamps structurally. Render imported text as text, never trusted HTML. Markdown structural markers/code require parsing or explicit plain-text preservation; formatting and named-entity fidelity need regression checks, not blanket promises.
- Names, numbers and idioms can still be mistranslated by neural engines. Compare numeric/name invariants and flag suspicious changes; do not silently “repair” semantics. Omit neutral/formal/casual controls: NLLB is not a demonstrated tone-control model.
- Sentence hover uses stable segment mapping, acknowledging that model output may merge/split sentences. Never imply exact word alignment. Synonym replacement applies to the exact selected range with a revision guard and undo; editing output invalidates alignment as needed.
- Summary defaults to source-language extraction with bounded sparse similarity work; select short/medium/long sentence budgets. Target-language mode translates the summary via the provider layer. Clearly label extractive versus generative output and retain the original text.

## Implementation steps and acceptance checks

| Step | Small deliverable | Required acceptance checks before closing |
|---|---|---|
| S1 | Scaffold Vite/TypeScript; commit design tokens and font/license choices; create planned scripts; inspect git/auth without exposing credentials. | Confirm Node/package engines and pin versions; dev server and production build pass; repository naming/base-path decision recorded; no secret/backend dependency. |
| S2 | Build responsive masthead, editors, language controls, action rail, status and empty/error states. | At 360 px and desktop, no clipped controls; keyboard order, labels, 44 px targets, focus, dark/light and reduced-motion checks; no banned style. |
| S3a | Provider contract and short-text MyMemory MVP with visible result/errors; fixed starter language pair controls. | Real browser-origin translation succeeds without keys; CORS, Unicode byte limit, quota/error/timeout handling verified; copyable result and provider identity visible. |
| S3b | NLLB worker, browser Translator fallback, token-aware segmentation, progress/cancel/resume/checkpoints. Commit and push usable MVP. | Real on-device translation; WebGPU or explicit unsupported result and working WASM test; cancel stale-result guard; resume without omissions/duplicates; paragraph/number tests; 20k-input responsiveness smoke; remote commit verified if auth available. Do not mark remote push passed if blocked. |
| S4 | Searchable model-supported language picker with native names, scripts and auto-detection. | Every picker code exists in tokenizer; native/English/code search; keyboard combobox; RTL; low-confidence/mixed/short detection states and manual override; provider pair mismatch handled. |
| S5 | Input/output and word speech, speed, pause/stop, voice availability. | Test voices arriving asynchronously, absent matching voice, speech error, long-text utterance queue and cancellation; distinguish remote/local voices; no silent failures. |
| S6 | Word selection bottom sheet, definitions/POS/examples/synonyms and replacement. | Live browser CORS checks for each enabled source; English success and missing entry; unsupported-language state; stale request guard, safe text rendering, exact-range replace/undo, keyboard focus return. |
| S7 | Source/target summaries and three lengths; optional browser generative summary. | Extraction runs offline in worker; source order retained; 20k text avoids dense all-pairs memory; target summary translates; unavailable browser API falls back; empty/one-sentence/mixed language cases honest. |
| S8 | Swap, copy, TXT export; TXT/MD/SRT drop; history; alignment hover/focus; offline cache; shortcuts. | Double swap correctness, clipboard failure fallback, export Unicode, SRT timings intact, import errors, history restore/delete, safe content, offline cold/warm reload distinction, cache eviction and shortcut conflicts. |
| S9 | Performance and accessibility remediation. | Responsive typing/cancel during inference; no unbounded DOM; contrast >=4.5:1 normal text and >=3:1 large text/control boundaries; keyboard/screen-reader walkthrough; reduced motion and 200% zoom. |
| S10 | Automated feature tests, real 20,000+ word translation, Lighthouse accessibility, screenshots and TEST_REPORT.md. | Execute evidence matrix below; fix failures and rerun affected checks; record actual environment/timing/memory and unsupported paths. Never label mocked inference or skipped long run as full success. |
| S11 | README, license/attribution, screenshots, demo script/Playwright recording, LinkedIn draft, GitHub Pages deploy. | README includes run/features/architecture/limits; public repo exact name, full source and reproducible build; live Pages smoke and asset/worker/cache paths pass; recording opens; caption has real repo URL and @CodeAlpha. User posts/submits. |

After each step update STATE.md and give a 3–5-line update; parallelize independent checks, not conflicting file edits. If credentials block pushing/deploying, finish all local artifacts first and report the exact remaining action.

## Evidence and final-test matrix

- Test harness: Playwright functional tests for every S2–S8 feature, dependency-isolated failure fixtures plus separate real-provider integration runs. Chromium/Firefox/WebKit where installable; native browser AI requires a compatible installed browser and separate recorded capability evidence. No requirement to pretend unsupported browser APIs work.
- Long run: translate a deterministic 20,000+ word multilingual/paragraph fixture with the real on-device engine; record source word/token counts, pair, model revision/dtype/backend, browser/OS/device, cold download time, warm translation time, output count, wall-clock timings and sampled memory with measurement method. JS heap alone is not total WASM/GPU memory; record unavailable measures as unavailable.
- During that run test edit/scroll responsiveness, cancel and resumed completion; reconcile every source segment ID, no silent truncation, no overlap duplicates, stable paragraph count, numeric invariants and sampled meaning/idioms. Quality checks are fixture-based review, not universal proof across all languages.
- Lighthouse accessibility target >=95 on the production preview; retain report, viewport, tool version and command. Also run automated accessibility checks and manual focus/screen-reader checks; a score alone is not accessibility certification.
- Screenshots: light/dark desktop, narrow mobile, translating/progress, dictionary sheet, summary, offline and error states. Use real output for portfolio claims.
- TEST_REPORT.md rows: requirement, test ID/command, environment, result (pass/fail/blocked), artifact path and limitation. Evidence includes live API/CORS, offline reload, model backend, 20k run and license checks. Do not create a completion report in Phase 1.
- CodeAlpha mapping: text input + source/target selection -> S2/S4; external translation API/request/result -> S3a; copy -> S8; speech -> S5; exact repository/full source/README/screenshots -> S11; LinkedIn recording/caption -> S11. Mark PDF comparison pending unless the actual PDF becomes available.
- Recording: dedicated Playwright demo scenario with video enabled; close context to finalize WebM. Script covers API translation, language change, on-device engine/progress, word lookup, summary, speech and limitations in ~60–90 seconds. [Playwright video docs](https://playwright.dev/docs/videos)
- Hosting: Vite base `/CodeAlpha_LanguageTranslator/`, GitHub Actions build + Pages artifact, no server routes; test service-worker scope and model/runtime URLs under that base. [Vite Pages deployment](https://vite.dev/guide/static-deploy.html#github-pages)

## Risks and claims that must not be made

- “Any length” means no arbitrary app word cap with incremental processing; finite RAM, disk, download time and provider quotas still apply. A successful 20k run proves that tested environment only.
- Offline is conditional on complete model/runtime/app cache and available local voices; dictionaries and API fallback are online. Storage can be evicted.
- Perfect meaning, idioms, names, numbers, full-document context and formatting cannot be guaranteed, even with paid APIs. Preserve structure and flag risks rather than advertise perfection.
- No universal reliable auto-detection, complete multilingual dictionary/synonym data, guaranteed voice, or cross-browser built-in AI exists. Explicit unavailable states are part of the product.
- No durable unlimited free translation endpoint or service-level guarantee; no browser-side secret can be kept private. Never work around service quotas or use an unverified public proxy.
- The first NLLB download and inference may be impractical on mobile/low-memory hardware; failed backend initialization must yield a usable supported fallback or clear unsupported state.
- Context overlap may fail alignment; retaining it at the cost of duplicate/missing text is unacceptable. If unresolved, document deviation and keep step incomplete for that requirement.
- External API CORS and live responses remain unverified after restricted-environment DNS failures; documentation alone is insufficient. S3/S6 must perform browser-origin probes.
- GitHub permissions/Pages enablement and actual PDF compliance are not yet verified; no publication or application code is authorized in Phase 1.

Font sources: [Newsreader](https://github.com/google/fonts/tree/main/ofl/newsreader), [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope). Both are listed under the Google Fonts OFL collection; retain exact license files when self-hosting.

## Implementation verification notes — 2026-12-10
- Actual browser API/CORS probes passed for MyMemory and dictionaryapi.dev, including MyMemory from deployed Pages origin. Initial sandbox DNS failures were environmental.
- The implemented neural segmentation uses small sentence inputs and bounded tokens after a large paragraph inference stalled. No context overlap is claimed. Exact repeated source segments use a bounded per-job cache.
- Real WASM q8 short and20,020-word repeated-fixture inference passed using locally streamed pinned model files; browser CDN streams stalled. Benchmark timing is not unique-document throughput.
- TEST_REPORT.md separates executed checks, fixture-only checks and unverified acceptance gates; omitted multilingual dictionaries/overlap and hardware-specific paths remain explicit limits.
