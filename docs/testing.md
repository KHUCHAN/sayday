# Validation evidence — free offline v1.6.0

## Interface language (v1.6.0)

The language change adds two actual Electron scenarios for top-bar/Settings synchronization, retained edits, durable language preference, independent Korean translations, all English primary pages, dialogs, compact layouts, translated import errors and unchanged real pronunciation/Voxlect results. The packaged test switches to English, restarts with its renderer cache cleared and verifies the saved language and journal. [Detailed language-flow evidence](language-v1.6.md). Numerical model benchmarks remain unchanged.

## UI / UX refresh (v1.5.0)

Two new actual Electron scenarios cover image loading, keyboard focus containment and return, Escape, custom draft preservation, safe deletion focus, compact dialogs, score/word replay and the exact recording/result surviving model-comparison navigation. Existing recording, real model, voice and journal scenarios are retained. [Flow notes and evidence](ui-v1.5.md). The model weights and backend numerical benchmark remain unchanged.

## Default Voxlect accent model (v1.4.0)

The actual FP32 ONNX port preserved all 339 native top-1/top-3 sets; both Q8 candidates failed and are excluded. Production CPU inference on this M5 Pro measured 110.7/112.9ms median/p95 for 10s WAV, excluding the quality gate and UI. Source and frozen workers passed 13 cases each, including 10/15/20/30s coverage, partial-noise reporting and invalid-input recovery. All 15 unit and 13 actual Electron tests passed. The packaged app passed real US/UK/Korean files, L1→Voxlect switching, word/phone feedback, both voices and restart. The new frozen build also passed 18 L1 and 50 voice requests. No physical-microphone coverage is claimed. [Full report and numerical evidence](voxlect-integration.md).

Earlier evidence below describes earlier releases and remains historical.

## L1 accent comparison (v1.3.0)

The two actual L1 classifiers were run on **215 distinct human speakers / 291 saved audio inputs / 582 production evaluations**. Poor classification results are disclosed separately from functional test passes: Korean top-1 recall was 15/30 for Wav2Vec2 (possible SAA training overlap) and 0/30 for DistilHuBERT (external SAA). Separate Mandarin-corpus recall was 23/125 and 6/125. See [protocol, results and limits](l1-accent-check.md).

Both [source](../benchmarks/l1-accent-2026-12-05/source-runtime.json) and [frozen](../benchmarks/l1-accent-2026-12-05/frozen-runtime.json) workers passed 18 real stdio requests, including malformed model selection, input quality rejection, recovery and actual Korean-L1 misclassifications. The frozen test repairs interrupted model files. The original Transformers 4.50.2 feature extractor and both checkpoints were separately rechecked on 90 recordings each; all top labels match the newer export toolchain.

The Electron L1 integration test checks the actual predictions from both models, model-switch/new-input/delete result clearing, warnings for unsupported native English, noise rejection/retry, malformed IPC, compact layout, zero HTTP requests and axe accessibility. The packaged `.app` independently runs both bundled models on the same attributed Korean recording. The earlier pronunciation and voice flows remain regression checks.

## Unit checks — 13 passed

Canonical PCM encoding and bounds, model-response normalization, missing/invalid probability rejection, quality-warning retention, local provider/session consistency, rejection of former cloud credential inputs, absent-runtime recovery, atomic Unicode journal persistence, corruption backups, version-1 migration without retaining credentials, local calendar activity/streaks, and honest score averages.

## Actual Electron UI integration — 13 passed

The tests launch and operate the real app, not component mocks:

1. Home → native example speech → MediaRecorder start/stop → audio import recovery when synthetic capture is silent → playback → saved note.
2. Forced microphone permission denial → usable file import → playback and journal.
3. Complete process restart → restored records → goal/settings persistence with no credential requirement.
4. Empty search → custom sentence → malformed-file error → actual audio import → self-review → export through real IPC/file write.
5. Sound lab, responsive widths 390/768/1280, and axe WCAG A/AA checks on each primary page.
6. Cancel deletion safely, then confirm deletion and inspect durable empty storage.
7. **Real local model inference:** import speech, press free assessment, inspect seven word results and phonemes, save a local model result, then change coffee to tea in the expected text and verify its low acceptability. HTTP is blocked in the app and network connections are blocked in the model worker. No scoring responses or models are mocked.
8. **Real offline accent inference:** public US and UK human recordings → expected top family; three ranked candidates without percentages; short/noisy input rejection, result clearing and recovery; compact layout and axe checks. Zero HTTP requests.
9. **Actual MediaRecorder auto-stop:** a real human recording injected as a Web Audio stream → actual encoding/decoding → wall-clock auto-stop in 28–38 seconds → valid 10–30-second decoded input and real inference. Hosted macOS can produce fewer virtual-source samples than elapsed wall time (one CI run decoded 18.24 seconds). The test records both clocks and separately uses a fixed 20-second human excerpt to require two real model sections at offsets 0 and 10 seconds. This tests the digital capture pipeline, not the physical microphone.
10. Accent-specific permission denial → real speech-file import → successful UK result.
11. Accent IPC rejects malformed, short and silent WAV, then recovers on actual US speech.
12. Both actual local neural voices preview successfully; choice saves and survives full restart. Invalid/non-English input is rejected; cancellation during generation and a subsequent real name-containing request recover. HTTP is blocked. [Voice flow evidence](../output/playwright/voice-integration.json).

The export dialog's file selection and one permission-denial scenario are replaced at the OS boundary. These do not replace the inference engine. Physical microphone acoustics remain unverified: this environment's synthetic device produced silence and the app recovered through actual speech-file import. See [capture-mode.txt](../output/playwright/capture-mode.txt).

Accent evidence: [import/quality/recovery](../output/playwright/accent-integration.json),
[capture source and duration](../output/playwright/accent-recording.json),
[US result](../output/playwright/20-accent-us.png), [UK result](../output/playwright/21-accent-uk.png).
All classification/assessment outputs come from actual local weights.

The real-inference flow and word mismatch are recorded in [real-model-integration.json](../output/playwright/real-model-integration.json), [correct reference screenshot](../output/playwright/10-real-local-feedback.png), and [wrong-word screenshot](../output/playwright/11-real-mismatched-word.png). The correct target coffee scored about 97% acceptability; the unspoken target tea about 26%.

## Packaged app — passed

The final supported runtime is Python 3.12.14. A clean pip environment passed
dependency checks, and the full 250/90 reference rerun retained the exact reported
quality metrics: [release-interpreter evidence](../benchmarks/model-selection-2026-12-05/python312-release-rerun.json).
Packaged tests also interrupt cold voice-worker initialization and verify cache
recovery. The UI cancellation test verifies that an in-flight real pronunciation
assessment survives voice cancellation.

`pnpm test:packaged` starts the actual `release/mac-arm64/Sayday.app`, without Vite or system Python. It verifies sandbox/context isolation, native example speech, actual speech import and playback, **bundled pronunciation and accent inference, word/phoneme rendering, actual US/UK accent results**, accent accessibility, zero HTTP requests, save, complete process restart and restored journal.

Evidence: [packaged-smoke.json](../output/playwright/packaged-smoke.json), `09-packaged-app.png`. The standalone runtime also passes [direct stdio model verification](../benchmarks/local-1.1.7/standalone-worker.json).

Both [source](../benchmarks/model-selection-2026-12-05/source-accent-runtime.json)
and [frozen runtime](../benchmarks/model-selection-2026-12-05/frozen-accent-runtime.json)
pass seven actual accent requests (US, UK, short, silence, noise, clipping, recovery).
The frozen check starts with an interrupted model-cache copy and verifies repair
from the checksum-verified bundle. The portable model matches all 270 original top
labels; the [frozen benchmark](model-selection.md) retains all 250/90 production
rerun records and coverage, separately from functional UI tests.

The source and frozen worker also pass 50 actual TTS requests each, including both
voices, all lesson/custom inputs, slow speed, invalid input and recovery. The
packaged app verifies Heart and Serena playback and persisted voice selection.
The separate [TTS comparison](tts-comparison.md) preserves 115 generated outputs,
independent ASR proxies and 210-word frontend export equivalence. No human
naturalness/MOS or physical speaker-audibility test is claimed.

## Human-rated evaluation — 250 actual recordings

Separate from functional UI tests, [performance.md](performance.md) documents an actual held-out pilot on 125 speakers and 1,558 words, with source/model hashes, every prediction, metrics, fixed thresholds and limitations. These numbers are not copied from an upstream model card.

## Accessibility and practical limits

Axe checks for WCAG 2 A/AA and 2.1 AA return zero detectable violations on the primary pages and populated local feedback studio. Electron single-frame compatibility mode is used; no rules are disabled. Responsive screenshots show no horizontal document overflow at the tested widths. This is not full screen-reader conformance certification.

Apple Developer ID signing/notarization, physical microphone quality, Korean-accent calibration and broad external-population accuracy remain unestablished. First-run timing varies; see the performance report.

## Reproduce

```sh
pnpm install --frozen-lockfile
pnpm setup:desktop
pnpm setup:model
pnpm build:model
.venv-model/bin/python scripts/prepare-accent-test-data.py
pnpm test
pnpm test:integration
pnpm dist:mac
pnpm test:packaged
```

CI performs unit/build checks on Linux; macOS builds the real model runtime, runs actual UI inference, packages the app and runs the packaged smoke. Check remote run status independently of these local results.
