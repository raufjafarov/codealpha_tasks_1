# Test report

Date: 2026-12-10 (Asia/Baku). Status: **verification in progress; this document does not certify completion**.

Only actual commands and observed evidence may change a row to PASS. Mocked network fixtures verify interface/error behavior, not live API availability or translation quality. Missing measurements remain unavailable.

Executed harness check: `npx.cmd playwright test -c tests/playwright.config.ts --list` exited 0 and discovered four tests. This validates test discovery only; no browser or application behavior was tested by that command.

| Requirement / check | Evidence command or artifact | Result | Limits / outstanding work |
|---|---|---|---|
| Static scaffold and build (S1) | `npm run typecheck`, `npm run build` | PENDING | Record tool versions and command output. |
| Responsive, keyboard, themes, motion (S2/S9) | Playwright shell checks; screenshots | PENDING | Include 360 px and desktop; manual screen-reader check separate. |
| External translation API (S3a; CodeAlpha) | Browser-origin MyMemory integration | PENDING | Official docs inaccessible during planning; live CORS/limits still need verification. |
| Neural WebGPU/WASM (S3b) | Real worker/model inference | PENDING | Record model revision, dtype, backend, bytes and startup time. |
| Progress, cancel, resume (S3b) | Worker integration and checkpoint checks | PENDING | Require no stale writes, omissions or duplicate segments. |
| Source/target language selection (S4; CodeAlpha) | Picker/detection tests | PENDING | Verify every selectable model code; uncertain detection must allow correction. |
| Speech (S5; CodeAlpha optional) | Actual voice and absent-voice checks | PENDING | Speech synthesis can be unavailable; synthetic tests do not prove audible output. |
| Dictionary and replacement (S6) | Real dictionary browser fetch plus UI tests | PENDING | English coverage only unless another source passes its gates. |
| Summary source/target/length (S7) | Worker and UI tests | PENDING | Extraction differs from abstractive summary; test bounded memory. |
| Copy/export/import/history/alignment/offline/shortcuts (S8) | Functional tests | PENDING | Warm offline reload differs from first-use offline. |
| 20,000+ word real translation (S10) | `npm run test:long` | PENDING | No timing or memory claim until actual completion. |
| Lighthouse accessibility >=95 (S10) | `npm run audit:a11y` and retained report | PENDING | Score is not a substitute for manual accessibility checks. |
| Screenshots / Playwright video (S10/S11) | Generated evidence artifacts | PENDING | Must show real output; video finalized by context closure. |
| README/source/repository (S11; CodeAlpha) | Repository inspection, remote URL | PENDING | Exact repo name: CodeAlpha_LanguageTranslator. |
| GitHub Pages deployment (S11) | Live URL and worker/asset smoke | PENDING | GitHub authentication/Pages permissions may block. |
| Actual CodeAlpha PDF comparison | PDF not supplied | BLOCKED | Mapping is based on the user's transcription only. |

## Long-run measurement record

Source words/tokens, language pair, model revision, dtype/backend, OS/device/browser, cold download bytes/time, warm translation time, output reconciliation, cancellation/resume timing and memory method: **not yet measured**. JavaScript heap is not total WASM/GPU memory. No app word cap is a design choice, not proof of unlimited resources.

## Documentation verification

Official [Playwright video documentation](https://playwright.dev/docs/videos) and [Free Dictionary API documentation](https://dictionaryapi.dev/) were accessible on 2026-12-10. MyMemory's official specification could not be opened in the research tool. These are documentation observations, not live CORS results.
