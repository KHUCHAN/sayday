# Voxlect Small: actual offline CPU inference, no additional training

[Measured tables, CPU compatibility details, limitations and reproduction](../../docs/voxlect-small-check.md).

- `sources.json`: pinned model/code/config URLs, byte sizes and SHA-256.
- `protocol.json`: frozen before inference; all 16 labels, broad-family mappings,
  CPU/no-training constraints, corpus and duration/quality policies.
- `audio-selection.json`, `corpus.json`: 233 actual speakers, 233 first10s views
  plus 108 first15s views; every waveform hash, no output-based selection.
- `native-attempt1.json`: strict-loader failure before any inference; preserved.
- `native-attempt2.json`: successful original-float32 CPU run, every output,
  timing, quality rejection, no-training fingerprint and invalid-input probe.
- `summary.json`: broad-family counts, speed, peak RSS and paired stability.
- `runtime-audit.json`: actual CPU mel inputs, audio-dependent features/logits,
  strict checkpoint loading and DNS/TCP blocking verified.
- `validation.json`: stored original/evaluation audio, model/code/protocol hashes,
  complete receipts, no weight changes and no production modifications checked.
- `requirements-compat.txt`, `environment.json`: small isolated compatibility
  packages and the actually reused research runtime.

North America is not a US-only label. East Asia cannot identify Korean versus
Mandarin. These development-visible reading-speech counts are not a blind
16-class benchmark or a nationality detector. Scores are uncalibrated diagnostics.
Source audio, weights and upstream code remain locally in ignored directories.
The upstream model/source state noncommercial use conditions; no new weights or
Torch dependency were added to the app or its installer.
