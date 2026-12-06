# Measured offline pronunciation performance

The v1.3.0 experimental **L1 accent-family** task is measured separately on 215 speakers in [L1 accent comparison](l1-accent-check.md). Its poor external classification results do not modify the word/phone scores reported here and cannot be interpreted as nationality accuracy.

For the later seven-configuration experiment, see the
[open-source comparison](open-source-comparison.md). This page describes the engine
actually shipped in Sayday v1.1.0.

These are our actual model outputs, not fixtures or an upstream headline. Engine: Pronunciada 1.1.7 + ZIPA q4, CPU, 4 threads, nativeness adjustment disabled. All raw derived outputs and source/model hashes are in [benchmarks/local-1.1.7](../benchmarks/local-1.1.7).

## Human-scored learner speech

SpeechOcean762 official **test split**: 125 held-out speakers, two uniformly sampled clips each, seed 20261205. Total **250 clips**, **1558 words**, 122 adult and 128 child recordings. No training, threshold selection or exclusions based on model correctness. All 1,558 reference words matched the output tokens and entered word metrics. One clip raised an audio-quality retry warning; the benchmark retains it, while the app hides poor-quality aggregate scores.

| Measure | Result |
| --- | ---: |
| Sentence total Pearson r vs expert total | 0.800 |
| Speaker-cluster bootstrap 95% CI (2,000 replicates) | 0.742–0.850 |
| Sentence Spearman rho | 0.766 |
| Sentence MAE out of 100 | 6.98 points |
| Word acceptability vs expert word accuracy, Pearson r | 0.577 |
| Word-error precision | 43.5% |
| Word-error recall | 62.2% |
| False-positive rate among acceptable words | 7.7% |
| Word-error ROC AUC | 0.905 |

Word errors were predefined as human accuracy **below 8/10**. A model flag is acceptability **below 0.60**, the same threshold as the app. Confusion counts: TP 84, FP 109, FN 51, TN 1314. The model flagged 193 words; 84 met the defined human-error criterion and 109 did not. This means word flags require listening and judgment. We do not call r = 0.80 an 80% accuracy rate.

## Speed and memory

| Measure | Observed |
| --- | ---: |
| Mean recording length | 3.78 seconds |
| Model wall-clock latency median / p95 | 57.7 / 86.2 ms |
| Longest model call | 436.3 ms |
| Median real-time factor | 0.0166 |
| Standalone worker cold boot | 527 ms |
| Standalone first scoring round trip | 80 ms |
| Standalone worker peak memory | 245.7 MB |
| Latest GUI click-to-feedback | 10115 ms |

Native benchmark calls used distinct clips, so these warm inference numbers are not repeated-audio cache hits. Machine: Darwin/arm64, Python 3.13.2. CPU was not isolated from ordinary OS activity. The benchmark process's approximately 1.6 GB peak includes the entire parquet dataset and is **not** the inference-worker footprint. The standalone worker measurement above excludes dataset loading.

The earlier first-ever GUI run took **9,621 ms**, including a model-reported 1,004 ms of scoring; another run took about 1.04 seconds. The source of the first-start variation was not isolated. Do not promise 58 ms button-to-feedback or assume first launch is the same as warm model inference.

## Real desktop workflow

The integration test imports macOS-generated speech, clicks free assessment, inspects seven real word results and phonemes, saves the result, and evaluates the same speech against a different target word. App HTTP requests are blocked in the test; the worker independently rejects Python network connections. No model, HTTP, cryptography or scoring response is mocked.

For audio saying *Could I get a small coffee, please?*, the standalone model returned **coffee 96.7%** acceptability. With the same audio and a target of *Could I get a small tea, please?*, it returned **tea 25.9%**. This shows a functional mismatch case, not a broad quality statistic. The second request reuses the same audio and can use the scorer's one-clip acoustic cache; do not present that request as uncached inference speed.

The packaged `.app` separately verifies bundled inference, word/phoneme rendering, audio playback, saved records and complete process restart. Screenshots: [correct sentence](../output/playwright/10-real-local-feedback.png), [wrong reference word](../output/playwright/11-real-mismatched-word.png). Raw workflow evidence: [real-model-integration.json](../output/playwright/real-model-integration.json), [packaged smoke](../output/playwright/packaged-smoke.json).

## Limits and interpretation

The original pronunciation speed/memory measurements above describe v1.1.0.
Version 1.2.0 retains the same engine/configuration and adds a separate accent
model. The [selected-model rerun](../benchmarks/model-selection-2026-12-05/production-rerun.json)
reproduces sentence r .80039, MAE 6.98024/100 and word-error P/R .43523/.62222.
Its timings include ordinary concurrent desktop activity and are not isolated
performance comparisons. Latest actual GUI/packaged timings are in the linked
workflow JSON, rather than a promised response-time target.

For the optional accent feature, raw first-10-second US/UK family classification
matched 55/60 background labels. The app's audio gate accepted 89/90 speakers,
including 59/60 US/UK cases; accepted family matches were 54/59. No inference
failed, and the rejected audio remains in the report. Export fidelity, the E16
research comparator and limits are documented in [model-selection.md](model-selection.md).

The corpus contains Mandarin L1 speakers, including children. **Korean-accent performance is not established.** The upstream calibrators were trained on this corpus's training split: the held-out test sample is in-domain, not a new independent population. We sampled 250 of 2,500 test clips. It is a pilot, not a comprehensive or high-stakes assessment.

Sentence predictions broadly track experts, but word flags have substantial false positives and miss some errors. The app is useful for repeat-and-compare practice; it is not a replacement for a qualified teacher or listener. Static articulation tips do not prove a physical tongue-position diagnosis. The model does not supply a free-speech transcript; reference text is labeled separately.

## Reproduce and sources

1. Prepare the exact runtime using `pnpm setup:model`.
2. Download the test parquet from `https://huggingface.co/api/datasets/mispeech/speechocean762/parquet/default/test/0.parquet` into `benchmarks/private/speechocean762-test.parquet`.
3. `.venv-model/bin/python scripts/benchmark-model.py`. The script fixes its speaker sampling and thresholds before inference and writes every prediction and metric.
4. Build the standalone worker, run `scripts/check-local-worker.py`, `pnpm test:integration` and `pnpm test:packaged`.

[SpeechOcean762 official corpus](https://www.openslr.org/101/) (Zhang et al., Interspeech 2021) reports independent ratings by five experts. [Hugging Face mirror](https://huggingface.co/datasets/mispeech/speechocean762). Raw recordings are not committed or included in the app. Dataset and model SHA-256 values appear in summary.json. All speeds and quality numbers above are locally measured rather than copied from a vendor's benchmark.
