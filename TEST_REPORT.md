# Test report

Date: 2026-12-10 (Asia/Baku). Environment: Windows, Node 24.12, Vite 8.4.2, bundled Playwright Chromium, production preview at `/CodeAlpha_LanguageTranslator/`.

## Executed evidence

`npx.cmd playwright test -c tests/playwright.config.ts`: **13/13 passed**, 26.4 seconds. The suite separates deterministic network fixtures from an actual public-service CORS test. The suite includes the real demo recording and public Pages smoke. Final regression includes warm offline shell/summary and checkpoint forwarding through an explicitly labelled worker fixture, after the final source changes.

| Requirement/check | Result | Evidence and limit |
|---|---|---|
| Production build/typecheck | PASS | `npm.cmd run build`: TypeScript + Vite completed successfully. |
| Text input, source/target controls (CodeAlpha) | PASS | Shell visible at desktop and 360 px; no horizontal overflow. `artifacts/desktop.png`, `artifacts/mobile.png`. |
| Automated accessibility | PASS | axe scan: zero violations after correcting theme button accessible name. Keyboard/screen-reader manual certification is not claimed. |
| Lighthouse accessibility | PASS | **100/100**, Lighthouse 13.8.0, production preview. `artifacts/lighthouse.report.html` and `.json`. This is an automated score, not full accessibility certification. |
| MyMemory translation API (CodeAlpha) | PASS | Real browser-origin GET returned HTTP200; actual translation shown in demo. Fixture tests separately verify response/error UI. Live Pages-origin MyMemory translation also passed. |
| Dictionary CORS | PASS | Real dictionaryapi.dev request returned HTTP200 from preview origin. English dictionary only. |
| API error/limits | PASS | Fixture quota message remains visible; 170 CJK characters rejected as >500 UTF-8 bytes before request. No quota-evasion batching. |
| Copy/download (CodeAlpha optional) | PASS | Clipboard success status and `translation.txt` download event verified. |
| Swap/history | PASS | Translation swaps into input; IndexedDB history appears and clear removes records. |
| Summary | PASS / LIMITED | Offline-capable worker extraction tested with browser Summarizer disabled; source sentences retained. Target summary and native generative model execution not proven here. |
| Dictionary replacement/undo | PASS | Fixture definition/synonym; exact selection replaced and undo restores original. Real dictionary lookup also shown in demo. |
| Speech (CodeAlpha optional) | PASS / LIMITED | Missing-voice state tested with empty voice list. Audible native output and all language voices not verified. |
| Search/theme/motion | PASS / LIMITED | Picker filtering and dark class verified with reduced-motion emulation. Full visual contrast/manual motion review not claimed. |
| Cancel stale API write | PASS | Escape cancels delayed response; later result does not alter output. |
| 20,000+ word input | PASS | 21,000-word input retained and remained editable. **This is not a 20k translation benchmark.** |
| Neural model/backend/20k translation | PASS / LIMITED | Real NLLB WASM q8 translated 20,020 source words / 182 paragraphs in 11.587s warm job. Only 2 chunks required inference; 1,818 repeated chunks reused exact per-job memoized results. Local pinned model transport isolated inference from an incomplete upstream browser download. See artifacts/benchmark.json; this does not establish diverse-document throughput. |
| Warm offline shell/summary | PASS | Production shell and summary worker cached online; offline reload and extractive summary passed. `artifacts/offline.png`. Full neural model offline remains unverified. |
| Resume checkpoint plumbing | PASS / FIXTURE | Matching IndexedDB checkpoint forwarded to worker fixture and output retained. Separately, real worker checkpoint replay matched the complete output exactly; full application reload/resume remains unverified. |
| Alignment/full model offline | NOT VERIFIED | Full-model cache and end-to-end reload/resume remain unverified by UI suite. |
| Import | PASS / LIMITED | TXT import round-trips text; SRT translation fidelity not covered by this test. |
| Real demo recording | PASS | `artifacts/demo.webm`: real MyMemory output, extractive summary and English dictionary lookup; no mocked demo output. Short recording rather than narrated 60–90 second presentation. |
| Repository | PASS | https://github.com/raufjafarov/CodeAlpha_LanguageTranslator ; exact required name, full source publication handled by orchestrator. |
| Live Pages | PASS | https://raufjafarov.github.io/CodeAlpha_LanguageTranslator/ ; deployed UI and real MyMemory translation passed. `artifacts/live-pages.png`. Initial in-progress deployment 404 resolved. |
| CodeAlpha PDF | BLOCKED | Actual PDF unavailable; mapping uses supplied transcription. |

## Reproduction

Run `npm ci`, `npm run build`, then `npx playwright test -c tests/playwright.config.ts`. The configuration starts Vite production preview on port 4173. Run Lighthouse against that same running preview using `npx lighthouse http://127.0.0.1:4173/CodeAlpha_LanguageTranslator/ --only-categories=accessibility --output=html --output=json --output-path=artifacts/lighthouse --chrome-flags=--headless`.

The restricted sandbox initially forbade local sockets; tests succeeded with approved local/network access. An earlier development-server test was disrupted by edits/reloads; final results above are against the production build. No application failure was hidden by fixture-only claims.

## Remaining quality/resource limits

Model download, browser/device support, public API quotas, uncertain detection, missing dictionary entries and unavailable voices remain material limits. Exact names/idioms/numbers/formatting cannot be universally guaranteed. Cache eviction prevents a permanent offline guarantee. Neither JavaScript heap nor total WASM/GPU memory was measured by the UI suite. A successful benchmark on one device cannot establish unlimited text support.





## Neural benchmark evidence and unmet guarantees

Model revision `261c31d1a5732c67cdd16d80e8d6088507c7ccea`, Transformers.js 3.8.1, WASM q8, Chromium 159.0.8154.6 on Windows x64 / Intel i9-13980HX. The 20,020-word repeated fixture produced 21,840 target words with 182 paragraphs and 2,182 structural segments. No segments were omitted by the benchmark reconciliation. See [benchmark.json](artifacts/benchmark.json). Post-run Chromium JS heap sample was 24.5 MB (29.4 MB allocated); this excludes total WASM/GPU memory and is not a peak. Peak total memory and reliable cold browser-download time remain unavailable.

Upstream browser transfers did not complete during development; HMR reloads interrupted diagnostic pages, so a CDN outage is not established. Exact pinned files downloaded using shell HTTPS and were streamed locally for the real neural tests. Headless WebGPU had no adapter, so its inference path is unverified; WASM works. The first large paragraph job stalled; sentence segmentation resolved the tested fixture. A failing GPU initialization now requests a fresh WASM worker instead of reusing a poisoned runtime.

Context overlap is deliberately disabled because safe cross-language deduplication was not demonstrated. Exact idioms/names/numbers/Markdown formatting are not guaranteed; SRT timestamps have structural preservation code but a full SRT translation regression remains unverified. The model cache emitted Cache.put internal-error warnings during diagnostics, so persistent neural offline readiness is not established. Complete neural-model offline reload, actual hardware voice audibility, native browser summarization, target-summary UI, broad multilingual detection quality and manual screen-reader assessment remain uncertified. This report is complete evidence of what ran, not a claim that every original product acceptance gate passed.

The neural benchmark drives the real worker directly; it does not establish end-to-end 20k UI checkpoint responsiveness. Production shell long-input editing and cancel behavior have separate tests. The recorded failed external-font request belongs to the diagnostic development page; the production build self-hosts its fonts.

Final neural segmentation: Intl.Segmenter with feature detection and conservative title/initial merging, version `sentence-intl-v2`; token ceiling 96. Decimal/title fixture `Dr. Smith paid 12.50 dollars. Next sentence!` passed; see artifacts/segmentation.json. Final benchmark errors array is empty.

Final regression after source/segmentation/checkpoint-version and bottom-sheet styling: `npm test` exited 0, **13/13 passed in 26.4s**. A preceding run rejected the old v1 checkpoint fixture correctly; the fixture was updated to the versioned v2 contract and the complete suite reran successfully.

## Published release verification

Source/evidence commit `c3542a3` deployed successfully in [Pages run 48586090761](https://github.com/raufjafarov/CodeAlpha_LanguageTranslator/actions/runs/48586090761). Final HTTP smoke returned 200 for HTML, latest `index-mI6uBQyr.js` with v2 checkpoint key, and service worker. Final documentation/state commit changes no application assets.

## Bug fix

2026-12-10, baseline `c3e373e`. Existing layout/features and pinned dependencies/model revision retained. The following evidence supersedes the earlier short-text-only fallback and uncertain-detection behavior.

### Reproduction

Served the production build at `http://127.0.0.1:4174/CodeAlpha_LanguageTranslator/`, driven by installed Playwright Chromium. [Baseline logs](artifacts/bug-reproduction.json) include console, worker messages/errors and request/failed-request listeners. No page/worker exception or failed request was observed during the baseline probes. Initial execution failed because the sandbox used a different browser path and denied HTTP; using the installed browser path and network-enabled execution resolved the test infrastructure failures.

| Input | Exact stopping point / evidence |
| --- | --- |
| `train`, auto source, Turkish, local engine | Worker `detected` with `code:null, uncertain:true`; status `Detection uncertain. Choose the source language.`; empty output, no model/API request. The handler calls finish and returns here. |
| 8-word sentence | Detection resolves English, then real NLLB download events; `No WebGPU adapter; using WASM.`; empty output during the five-second probe. |
| Exactly 2,000 words | Same load stage; tokenizer and encoder/decoder byte events, empty output during the probe. This proves loading began, not that initialization completed or failed. |
| Typing each input, waiting 900 ms | `Ready. Select a source language or use automatic detection.`; no translation request. The original input listener only updated word count. |

### Likely cause checks

| Check requested | Confirmed / ruled out with evidence |
| --- | --- |
| (a) Download/initialization, URL, CORS, WebGPU/WASM, cache | URL includes the pinned model revision; real tokenizer and ONNX loaded/total events establish that downloading and CORS worked in this probe. No WebGPU adapter; WASM loading attempted. Full initialization/cache reuse was not reached in the five-second window. Recreating the worker discarded in-memory model readiness. Cache persistence remains device/storage-dependent. |
| (b) Detection / not-ready engine guard | Confirmed: uncertain detection terminated the word job. Local mode had no fallback; Auto only fell back after error or a 90-second no-progress timer, leaving loading on the critical translation path. |
| (c) Click / input / debounce wiring | Click was wired and emitted detection/load. Live translation was absent: no debounce or translation call in the input listener. |
| (d) Base path / file protocol | Ruled out for reproduction: HTTP project path loaded the hashed module worker and delivered detection/load messages. Production Vite base stays unchanged. |
| (e) MyMemory request, byte limit, language mapping | No API call was made before the detection return; the original function rejected entire inputs over 500 bytes. The suspected `en-Latn|tr-Latn` rejection is **ruled out**: both it and `en|tr` returned HTTP200/responseStatus200, `tren`. `en|zh-CN` also succeeded. [Real probes](artifacts/bug-real-api.json). Explicit API codes now avoid relying on script-qualified aliases. |

### Fix

`src/translation.ts` separates model loading from requests. Auto uses a ready NLLB worker, an available browser Translator pack, then MyMemory; background model failure cannot block online translation. Native browser AI stays in async window adapters. Worker errors, unreadable messages, timeouts, HTTP/quota/network/empty-result errors all reject visibly; the UI offers Retry translation.

Detection is advisory: browser ranking when already available, otherwise worker ranking, otherwise a script/English guess marked uncertain. The source selector remains Auto until manually changed; text is preserved. Live translate defaults on, debounces 600 ms, aborts replaced work and ignores stale results. For long input it explicitly previews only the first paragraph/up to 600 codepoints; Translate always uses the full input.

Model callbacks display real loaded/total MB and percentage for reported files; unknown totals say so. Cancel model download terminates that worker while fallback remains usable. Retry model reuses completed browser-cache files when available; partial downloads may restart. Fresh-worker WASM retry avoids a rejected WebGPU session. A ready model is retained between translations. Cancelling inference invalidates only its own worker, so stale cleanup cannot cancel the replacement request.

Online chunking runs in a worker, bounds requests to 450 UTF-8 bytes, preserves codepoints, whitespace, paragraph breaks, SRT cue numbers and timestamps, and memoizes exact repeated segments within a job. Checkpoints include request/engine version and provider; Resume only reuses chunks from the matching provider. The original design is retained; Translate hover contrast is repaired.

### Language code mapping checks

| UI locale | NLLB | API / browser code |
| --- | --- | --- |
| en-Latn | eng_Latn | en |
| az-Latn | azj_Latn | az |
| tr-Latn | tur_Latn | tr |
| ru-Cyrl | rus_Cyrl | ru |
| es-Latn | spa_Latn | es |
| fr-Latn | fra_Latn | fr |
| de-Latn | deu_Latn | de |
| ar-Arab | arb_Arab | ar |
| zh-Hans / zh-Hant | zho_Hans / zho_Hant | zh-CN / zh-TW |
| ja-Jpan | jpn_Jpan | ja |

The ten requested mappings are asserted against outgoing request URLs; the real service probes separately establish en/tr/zh-CN execution. Other picker entries use their mapped base ISO code; an unsupported provider pair produces an explicit service error. Broad translation quality or all 202 online pairs are not certified.

### Test evidence

Final run: **28/28 passed in 43.0 seconds**, zero skipped/flaky/failed. [Machine-readable evidence](artifacts/bug-test-results.json) includes individual results and source SHA256 hashes. TypeScript and production build pass. The full suite includes axe (zero violations), narrow viewport, prior tools/offline shell tests, and the new bug-fix scenarios in `tests/bug-fix.spec.ts`.

| Proof | Evidence |
| --- | --- |
| Real short word, sentence, 2,000-word translation with model host blocked | No translation response fixtures; `train` → `tren`; completed sentence and repeated 2,000-word input; [responses](artifacts/bug-real-api.json), [word](artifacts/bug-real-api.png), [sentence](artifacts/bug-real-sentence.png), [long](artifacts/bug-real-2000-words.png). |
| Deterministic click cases | Separate short/sentence/2,000-word response-fixture tests; complete source chunk reconstruction equals original input; no request >450 bytes. Screenshots named `bug-fixture-*` are test fixtures, not demos. |
| Live / uncertain / fallback / retry | Debounce timing, previous fetch cancellation, stale-result exclusion, toggle off, explicit long preview/full button, uncertain detection/manual override, real worker model-host network abort and API failure/retry. |
| Cancel / Resume | Actual chunking and IndexedDB checkpoint test reuses completed online segments exactly once; delayed cancelled result ignored. [Resumed fixture](artifacts/bug-fixture-resumed.png). |
| Model / browser lifecycle | Labelled worker/browser API fixtures verify loaded MB/%, separate download cancel/retry, fresh WASM worker, ready-model priority, browser-provider priority and rapid local edit cancellation. These are adapter checks, not proof of native model inference. |
| Worker module failure | Actual module URL aborted; visible worker error and Retry; unblocking the module makes retry succeed. |
| Unicode / SRT | Multibyte text and emoji remain whole; paragraphs, cue numbers and timestamps unchanged in an identity-response fixture. |

No mock results are used in the real API screenshots or the demo recording. Full cold browser model download/offline neural cache, hardware WebGPU and native browser AI quality remain uncertified in this fix. MyMemory quota, network access and provider-pair support still apply; a repeated 2,000-word fixture is not a unique-document throughput guarantee.

### Commit, push and live verification

Fix [edb6703](https://github.com/raufjafarov/CodeAlpha_LanguageTranslator/commit/edb6703) pushed to `origin/main`; remote SHA verified. [Pages run 48594895997](https://github.com/raufjafarov/CodeAlpha_LanguageTranslator/actions/runs/48594895997) initially failed at deploy-pages with `No artifacts named "github-pages" were found`; its recommended rerun succeeded without workflow changes. The deployed `index-DhetR43X.js` exposes checked Live translate and default Auto. Playwright on the public HTTPS site, with the model host deliberately blocked and no translation response fixtures, produced `train` → `tren`, provider `MyMemory · online translation`, `Detected: English (Latn) (uncertain)`. [Live evidence](artifacts/bug-live-pages.json) · [Live screenshot](artifacts/bug-live-pages.png). This follow-up evidence commit changes no application code.
