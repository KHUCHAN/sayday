# Sayday ☀︎ — free, offline pronunciation practice for Mac

**No account. No API key. No per-minute charges. Your voice stays on your Mac.**

Sayday helps Korean-speaking learners practice everyday American English: listen → record/import → real word and phoneme feedback → replay → try again. The engine, weights and Python runtime are bundled in the app. Users do not install developer tools or download a model separately.

![Real local pronunciation feedback](output/playwright/10-real-local-feedback.png)

## Install and practice

[Download the latest Mac release](https://github.com/KHUCHAN/sayday/releases/latest). **Version 1.6.0 adds a persistent 한국어 / English switch in the top bar**, alongside offline word feedback, regional Accent explorer and two neural example voices. Requires Apple Silicon and macOS 14+. This community build is not Developer ID signed or Apple notarized; macOS may require Privacy & Security → Open Anyway after your first attempt. Intel builds are unverified.

Choose Today or a topic, listen at normal/slow speed, record up to 28 seconds, then press **무료 발음 평가하기**. Inspect the words and sounds, replay, save a note, and try again. Six topics include 18 sentences; custom sentences are supported. File import works when the microphone is denied or silent: 0.5–30 seconds, up to 20 MB, in WAV/MP3/M4A or browser-supported audio.

Choose **Heart (Kokoro)** or **Serena (Kitten Nano)** in Settings → 예문 목소리,
preview and save. Both generate English locally, including custom sentences;
Samantha is no longer the app's example voice. The selected weights are 92.4 MB
and 17.4 MB, with a shared English frontend; model size excludes the rest of the
installer. [Actual 115-output TTS comparison, listening samples and limits](docs/tts-comparison.md).

Sound lab gives Korean or English articulation guidance for /l/, /ɹ/, /θ/, /v/, /ɪ/–/i/ and stress. My progress records genuine activity, notes and model results. Settings controls goals, speaking speed, Korean text, JSON export and confirmed deletion. There are no cloud keys or upload settings.

**Accent explorer:** record or import 10–30 seconds of English to see the three closest supported accent families. At more than 15 seconds it analyzes the first and last 15 seconds, combines their logits and reports agreement; these windows cover the whole recording. This does not identify nationality or measure an American percentage. Its 16 broad classes include **East Asia** and **North America**. East Asia cannot separate Korean/Mandarin/Japanese, and North America cannot separate US/Canada. Other is a learned category, not a reliable unknown detector. **Voxlect is for noncommercial use only**, under its original model card and source terms. Results and audio remain transient on your Mac.

![Actual offline Accent explorer result](output/playwright/20-accent-us.png)

**Experimental L1 comparison:** choose **다른 모델과 비교** in Accent explorer; the same recording can also be analyzed with Wav2Vec2 (11 families, including Korean and English) or DistilHuBERT (6 L2 families, including Korean; no English/unknown). These do **not** reliably identify nationality or L1. Real tests on 215 speakers found Korean top-1 recall of **15/30 and 0/30**, and external Mandarin recall of **23/125 and 6/125**, respectively. Wav2Vec2's Korean test may overlap its SAA training. The app shows the limitations and measured counts, with ranked labels rather than confidence percentages. [Saved-audio experiments, fidelity and test evidence](docs/l1-accent-check.md).

## Korean / English interface — v1.6

Use **한국어 / English** in the top bar, or Settings → Interface language. The choice saves immediately and survives restart. Menus, coaching, feedback explanations, dialogs, errors and dates follow your selection. The current recording, scores and notes stay in place. Korean sentence translations are independently controlled by Settings → Show Korean translations.

![English interface with the top language switch](output/playwright/40-english-home.png)

[Language-flow validation](docs/language-v1.6.md).

## Clearer practice flow — v1.5

The home shows a real recommended lesson and a direct accent shortcut. Optional illustrated help, score meaning, custom-sentence entry, accent guidance and safe deletion are native dialogs with keyboard focus, Escape and focus return. Experimental model comparison is a secondary screen that retains your recording and primary result. Select a scored word to hear that part of your recording. Reflection notes expand on request.

[Imagegen boards, shipped illustrations and exact final prompts](design/ui-v1.5.md) · [Actual flow and accessibility checks](docs/ui-v1.5.md). Decorative artwork is local; all controls, text and measured scores remain HTML.

## Measured performance

Real inference on **250 held-out learner recordings / 125 speakers / 1,558 human-scored words**, without mocked responses, fitting or threshold tuning:

| Measurement | Development Mac result |
| --- | ---: |
| Sentence total vs expert score, Pearson r | **0.800**, speaker-bootstrap 95% CI 0.742–0.850 |
| Sentence MAE on a 100-point scale | **6.98 points** |
| Inference median / p95 | **58 / 86 ms**, mean audio 3.78 seconds |
| Standalone cold boot / first request | **527 / 80 ms** |
| Worker peak memory | **246 MB** |
| Word-error precision / recall | **43.5% / 62.2%**, declared thresholds |

**Sentence scores are useful practice signals; individual word flags have substantial false positives.** Colored words mean “listen again,” not definitive errors. Sentence scores predict expert scores; word/sound percentages estimate acceptability and are a different measure. An r of 0.80 is not “80% accuracy.”

The corpus is Mandarin-accented English, including children. Korean-accent quality has **not** been established. This is an in-domain pilot, not a full independent validation. First evaluation in the GUI ranged from about 1.04 to 10.12 seconds across observed launches; first-use preparation is substantially slower than warm model inference. See [methodology, limitations and raw results](docs/performance.md).

Seven open-source model configurations were also run on the same 250 recordings,
with word-error precision/recall, actual mismatch/noise probes, failure coverage and
speaker-bootstrap intervals. See the [measured comparison](docs/open-source-comparison.md)
and [reproduction instructions](benchmarks/comparison-2026-12-05). These experiments
do not change the engine shipped in v1.1.0.

A separate [US / UK / Korean-L1 check on 90 human recordings](docs/american-accent-check.md)
tests actual accent classification. Pronunciation scores, regional accent labels
and native-like quality have different meanings. Version 1.2.0 bundles a verified
ONNX port of CommonAccent: all 270 export checks matched the original top label.
On the small fixed cohort, first-10-second US/UK family accuracy was 55/60 (91.7%);
the remaining categories and Korean accents do not have established accuracy.
See the [reselected models and frozen reference benchmark](docs/model-selection.md),
including actual E16 research results and licensing exclusions.

A later [lightweight CPU comparison](docs/lightweight-accent-check.md) tested three
new candidates and three existing models on 309 saved inputs from 233 real speakers.
With the production quality gate, CommonAccent kept 54/60 US/UK-family matches
(one correct UK recording is rejected), at a 48 ms warm median for 10-second audio.
A 50.69 MB regional DistilHuBERT reached 53/60 at 191 ms. Korean-L1 classification
remained weak: the new 223.35 MB WavLM/kNN bundle reached 13/30 on speakers absent
from its reference/scaler rows. These research results do not replace the app models.

The previously untested [Voxlect Small was then run locally without any training](docs/voxlect-small-check.md):
233 real speakers, 341 duration views, original 361.76 MB weights, four-thread CPU.
For 10-second recordings its broad-family matches were 52/60 on US/UK recordings,
21/30 on the Korean subset and 110/125 on Mandarin speakers, at a 159 ms median.
Its `East Asia` label combines Korean and Mandarin; these are not Korean-identity
accuracy figures. Version 1.4.0 now bundles the fidelity-checked **352.01 MB FP32 ONNX** port. Both ~97 MB Q8 candidates failed the declared numerical limits and are not shipped. All 339 accepted 10/15-second human views retain the original top-1 and top-3 sets. [App integration, actual runtime and test evidence](docs/voxlect-integration.md).

## Build and test

Developer requirements: Node 24 LTS, pnpm 11.25.0, **Python 3.12**, macOS 14+. The English voice frontend requires Python below 3.13. The distributed app includes its runtime and needs none of these developer tools.

```sh
pnpm install --frozen-lockfile
pnpm setup:desktop
pnpm setup:model          # build-time download, pinned and checksum verified
pnpm build:model          # standalone engine with weights and Python
.venv-model/bin/python scripts/prepare-accent-test-data.py # public evaluation fixtures, never bundled
pnpm dev
pnpm test
pnpm test:integration     # real Electron app, including real model inference
pnpm dist:mac             # refuses packaging without the offline runtime
pnpm test:packaged        # actual packaged .app and model
```

`pnpm dev:web` is a UI preview with separate browser-local records. Local model inference is a desktop feature. Use a standalone Node installation for development.

## Privacy and engineering

The renderer is sandboxed, with context isolation and no Node access. Validated IPC sends bounded 16 kHz mono PCM WAV to a persistent local worker over private stdin/stdout. There is no model HTTP server; a worker audit hook blocks Python network-connect and DNS calls. Timeouts and busy-state guards protect concurrent operations.

Audio exists only in the current studio, never in the journal. Microphone tracks, playback URLs and workers are cleaned up. Up to 1,000 recent sentence/score/note records are stored in `~/Library/Application Support/Sayday/practice.json` with serialized atomic writes and corruption recovery. The model cache is local. Existing journals survive the version-2 migration; obsolete cloud credentials are removed.

## Evidence, design and licenses

[Testing](docs/testing.md) · [Performance](docs/performance.md) · [Model](docs/speech-models.md) · [Architecture](docs/architecture.md)

[Imagegen board](design/main-and-studio.png) · [Icon](public/assets/app-icon.png) · [Final prompts](design/prompts.md)

Local engines: [Pronunciada 1.1.7](https://github.com/moglearn/pronunciada), with [ZIPA](https://github.com/lingjzhu/zipa) q4 weights, and [Voxlect Small](https://huggingface.co/tiantiaf/voxlect-english-dialect-whisper-small). **Voxlect forbids commercial use** and retains its original OpenRAIL/model-card and Responsible AI source terms. Sayday code is MIT; engines, weights, data and fonts retain their own licenses. See [notices](THIRD_PARTY_NOTICES.md) and [model/licenses](model/licenses). Upstream performance claims are not assumed to be our measurements.
