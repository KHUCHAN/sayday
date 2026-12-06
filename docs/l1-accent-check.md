# L1 accent-family experiments — v1.3.0

Both requested open classifiers are included as **experimental comparisons**, not nationality detectors. The measured external results are poor. Neither supports citizenship/ethnicity inference, an American percentage, or calibrated confidence. Their output does not change pronunciation scores or learning history.

## What was actually tested

We saved and hash-verified the real human audio locally. Raw recordings are excluded from Git, model archives and the installer. The app never downloads or uploads audio.

- **SAA90:** the existing frozen 30 US English-L1, 30 UK English-L1 and 30 Korean-L1 speakers, selected before these models were run. All first-10-second clips and all 76 available first-20-second clips were used. One UK speaker fails the shared quality gate in both views; rejection counts remain in the denominator.
- **SpeechOcean762 test:** all 125 Mandarin-L1 speakers, 61 adults and 64 children. Starting from the earliest test rows per speaker, concatenate that same speaker's recordings until 10 seconds is available, then crop to 10 seconds. These are constructed multi-sentence inputs, not continuous conversations. No speakers were combined, dropped by model result, or selected for success.
- This gives **215 distinct speakers, 291 saved inputs and 582 production-model evaluations**. Repeated duration views are not additional speakers. The already examined corpora are development evidence, not a newly sealed blind test.

[Pre-inference protocol](../benchmarks/l1-accent-2026-12-05/protocol.json) · [audio selection, source hashes and local paths](../benchmarks/l1-accent-2026-12-05/audio-selection.json) · [every result and confusion count](../benchmarks/l1-accent-2026-12-05/benchmark.json).

## Measured results

Top-1 predictions matching the documented L1, with quality rejections counted as unsuccessful:

| 10-second cohort | Wav2Vec2, 11 labels | DistilHuBERT, 6 labels |
| --- | ---: | ---: |
| Korean L1, SAA | **15/30 (50.0%)** | **0/30 (0.0%)** |
| Mandarin L1, separate SpeechOcean corpus | **23/125 (18.4%)** | **6/125 (4.8%)** |
| US + UK English L1, SAA | 56/60 (93.3%) | Unsupported; all accepted inputs forced into L2 labels |
| Korean L1 within top 3, SAA | 24/30 | 5/30 |

**Wav2Vec2 was trained on SAA. Its SAA figures may overlap training and cannot establish held-out accuracy.** Its single English label cannot distinguish US from UK. SpeechOcean is external to both models' stated training corpora, but contains children and concatenated short readings; this does not establish performance for continuous adult Korean speech. Only two L1 groups and native English are examined, so no overall 11/6-class accuracy or macro F1 is claimed.

DistilHuBERT was trained using recordings from 24 L2-ARCTIC speakers, split by files within speakers. Its author explicitly reports poor generalization outside that corpus. It has no native-English or unknown label. On our external SAA Korean cohort it predicts Hindi 15 times, Spanish 6, Vietnamese 4, Arabic 4 and Mandarin once. It is offered only as a visibly labeled comparison.

At 20 seconds Korean recall is 17/30 for Wav2Vec2 and still 0/30 for DistilHuBERT. For each model, 65/75 quality-accepted pairs retain the same top label between 10 and 20 seconds. Stability is not correctness.

Observed four-thread CPU inference on this development Mac, including the shared quality check and WAV decoding but excluding model initialization: Korean 10-second median/p95 **329/381 ms** (Wav2Vec2) and **249/333 ms** (DistilHuBERT). These are local observations, not controlled hardware comparisons or a GUI latency guarantee. See raw platform, loading and per-input timings in the report.

## Model portability and fidelity

| Model | Pinned revision | Shipped ONNX |
| --- | --- | ---: |
| [Vrund Dobariya Wav2Vec2](https://huggingface.co/vrund1346/wav2vec2_accent_classification_v2) | `6cc5b26e9acde7b913e108899d6ef64de7811bbb` | float32, 378,519,147 bytes |
| [kaysrubio DistilHuBERT](https://huggingface.co/kaysrubio/accent-id-distilhubert-finetuned-l2-arctic2) | `0f2278352fca960771fd476bec4a6e61a28cda3c` | dynamic QUInt8 MatMul/Gemm, 50,688,426 bytes |

Both source model cards declare Apache 2.0; cards and license accompany the models. No Torch, Transformers or remote model code is required by the installed app.

All 90 first-10-second inputs were compared against the original float32 Torch checkpoint. Float32 ONNX preserved **all top-1 and top-3 sets** for both models (maximum softmax deltas 0.00002394 / 0.000001004). Wav2Vec2 8-bit preserved only 85/90 top labels and 62/90 top-3 sets, with maximum probability delta 0.954: **rejected**. DistilHuBERT 8-bit preserved 89/90 top labels and top-3 sets, maximum delta 0.0161, meeting the predeclared ≥98% agreement and ≤0.03 delta limits. This one quantization disagreement is disclosed; its poor accuracy is already present in the original checkpoint.

Dynamic 20/30-second exports were checked on the first qualifying US/UK/Korean source in the frozen selection. A separate Transformers 4.50.2 / Torch 2.8.0 recheck with the published feature extractor matched the newer export toolchain's top label on **90/90 inputs for each original checkpoint**. Feature-normalization delta was exactly zero; maximum softmax deltas were 0.000002515 / 0.000000202. The poor external predictions are therefore not explained by these library or export differences. Export probabilities are diagnostic evidence only; the app exposes **three ranked labels**, not probabilities.

[Wav2Vec2 export evidence](../benchmarks/l1-accent-2026-12-05/wav2vec2-export.json) · [DistilHuBERT export evidence](../benchmarks/l1-accent-2026-12-05/distilhubert-export.json) · [original library recheck](../benchmarks/l1-accent-2026-12-05/original-version-check.json) · [bundle manifest and archive checksum](../model/l1-manifest.json).

## Application verification and reproduction

Use Accent explorer → import/record 10–30 seconds of English → **모어 영향 분석하기**. Change **비교할 모델** to run the other classifier on the same recording. A new recording/import, deletion or model change clears stale results. Both model limitations and actual measured counts appear next to the action. Models are lazy-loaded and the previous L1 encoder is released on switching. Pronunciation, regional accent and L1 operations share the assessment busy guard; TTS remains a separate process.

The source and frozen workers each run 18 actual requests, covering US/UK/Korean recordings, both models, short/silent/noisy/clipped input, recovery, invalid model identifiers and model switching. The frozen test begins with an interrupted cache. The actual Electron flow verifies results, clearing, native-English warnings, accessibility, compact layout, offline operation and malformed IPC. The packaged `.app` checks both models using the Korean recording, including its real misclassifications.

```sh
.venv-model/bin/python scripts/prepare-accent-test-data.py
.venv-model/bin/python scripts/check-l1-runtime.py
.venv-model/bin/python scripts/check-l1-runtime.py --runtime model-runtime/sayday-model/sayday-model
.venv-model/bin/python scripts/benchmark-l1.py # needs the privately stored attributed research corpora
pnpm test:integration
pnpm test:packaged
```

Torch export and original-version checks use isolated research environments, as described in their script headers. Run `python3 scripts/fetch-l1-sources.py` to retrieve their exact source artifacts from pinned revisions and verify every original hash. Then use `scripts/export-l1-models.py`, `scripts/check-l1-original.py` and `scripts/archive-l1-models.py` in the documented research environments. These scripts do not mutate the production dependency set or the older frozen pronunciation/regional benchmarks.

Raw SAA data: Weinberger, Speech Accent Archive, George Mason University, [official download](https://accent.gmu.edu/download/), CC BY-NC-SA 4.0, evaluation only. SpeechOcean762: [original corpus](https://github.com/jimbozhang/speechocean762), test parquet hash preserved in the earlier benchmark. No gated L2-ARCTIC audio was obtained; access was unavailable, so no new external Korean-corpus validation is claimed.
