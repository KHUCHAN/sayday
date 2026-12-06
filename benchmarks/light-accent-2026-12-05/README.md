# Lightweight local accent comparison

[Interpretation, measured tables, limitations and reproduction](../../docs/lightweight-accent-check.md).

Three new sub-500MB source bundles and three existing app models were actually run
on this Mac's CPU, with network access blocked during inference. No new packages
were installed. The app and its published installer were not changed.

- `protocol.json`: frozen before these candidates were inferred; mappings, limits,
  reference exclusion, quantization criteria and metrics.
- `candidate-review.json`, `sources.json`: reviewed candidates, exact selected
  revisions, source file sizes and verified SHA-256.
- `novel-korean-selection.json`: metadata-only selection of 30 Korean-L1 speakers
  absent from all WavLM reference/scaler source rows (12 overlap earlier project
  evaluation; 18 additional speakers). No output-based selection.
- `audio-selection.json`: 309 saved views of 233 distinct real speakers, including
  duration pairs and the overlapping Korean subset without double-counting people.
- `*-fidelity.json`: all 90 source/FP32/Q8 comparisons for each new candidate.
- `*-benchmark.json`: all predictions, ranks, times, quality rejections and raw
  silence/noise/short/clipping probes. Scores are diagnostics, not nationality confidence.
- `summary.json`: recomputed cohort counts and CPU time/memory statistics.
- `published-worker-parity.json`: independent published JavaScript math checked
  against real-audio Python ONNX/VAD results on US/Korean/Mandarin samples.
- `*-environment.json`: exact reused research and production runtime versions.
- `validation.json`: all original SAA FLACs, SpeechOcean parquet, evaluation WAVs,
  model files, executed-code/protocol hashes and completed receipts verified.

Source audio, reference embeddings, private parity waveforms/vectors and model
weights remain in ignored local directories, outside Git and the installer.
SAA-derived data are evaluation-only under CC BY-NC-SA 4.0. See the linked report
for attribution, source/model licenses and the limits of these reading-speech labels.
