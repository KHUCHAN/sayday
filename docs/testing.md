# Validation evidence — free offline v1.1.0

## Unit checks — 13 passed

Canonical PCM encoding and bounds, model-response normalization, missing/invalid probability rejection, quality-warning retention, local provider/session consistency, rejection of former cloud credential inputs, absent-runtime recovery, atomic Unicode journal persistence, corruption backups, version-1 migration without retaining credentials, local calendar activity/streaks, and honest score averages.

## Actual Electron UI integration — 7 passed

The tests launch and operate the real app, not component mocks:

1. Home → native example speech → MediaRecorder start/stop → audio import recovery when synthetic capture is silent → playback → saved note.
2. Forced microphone permission denial → usable file import → playback and journal.
3. Complete process restart → restored records → goal/settings persistence with no credential requirement.
4. Empty search → custom sentence → malformed-file error → actual audio import → self-review → export through real IPC/file write.
5. Sound lab, responsive widths 390/768/1280, and axe WCAG A/AA checks on each primary page.
6. Cancel deletion safely, then confirm deletion and inspect durable empty storage.
7. **Real local model inference:** import speech, press free assessment, inspect seven word results and phonemes, save a local model result, then change coffee to tea in the expected text and verify its low acceptability. HTTP is blocked in the app and network connections are blocked in the model worker. No scoring responses or models are mocked.

The export dialog's file selection and one permission-denial scenario are replaced at the OS boundary. These do not replace the inference engine. Physical microphone acoustics remain unverified: this environment's synthetic device produced silence and the app recovered through actual speech-file import. See [capture-mode.txt](../output/playwright/capture-mode.txt).

The real-inference flow and word mismatch are recorded in [real-model-integration.json](../output/playwright/real-model-integration.json), [correct reference screenshot](../output/playwright/10-real-local-feedback.png), and [wrong-word screenshot](../output/playwright/11-real-mismatched-word.png). The correct target coffee scored about 97% acceptability; the unspoken target tea about 26%.

## Packaged app — passed

`pnpm test:packaged` starts the actual `release/mac-arm64/Sayday.app`, without Vite or system Python. It verifies sandbox/context isolation, native example speech, actual speech import and playback, **bundled model inference, word/phoneme rendering**, save, complete process restart and restored journal.

Evidence: [packaged-smoke.json](../output/playwright/packaged-smoke.json), `09-packaged-app.png`. The standalone runtime also passes [direct stdio model verification](../benchmarks/local-1.1.7/standalone-worker.json).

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
pnpm test
pnpm test:integration
pnpm dist:mac
pnpm test:packaged
```

CI performs unit/build checks on Linux; macOS builds the real model runtime, runs actual UI inference, packages the app and runs the packaged smoke. Check remote run status independently of these local results.
