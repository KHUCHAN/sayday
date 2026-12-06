# Model selection and frozen benchmark — 2026-12-05

## v1.4.0 current decision

Accent explorer now uses **Voxlect Small FP32 ONNX**, at the user’s selection, to add broad East Asia support. Pronunciada/ZIPA and the two example voices are unchanged; the two older L1 classifiers remain optional comparisons. Both Q8 conversions failed numerical fidelity, so they are excluded. All 339 accepted human views matched original native top-1/top-3 sets in the FP32 port. North America and East Asia are broad acoustic labels, not nationality or Korean-vs-Chinese judgments. The model is noncommercial only. See [integration and validation](voxlect-integration.md), [original native evaluation](voxlect-small-check.md), and [pinned runtime manifest](../model/voxlect-manifest.json).

The decisions and frozen benchmark below describe earlier versions and remain intact for reproducibility.

## v1.3.0 L1 comparison

The requested Wav2Vec2 11-label and DistilHuBERT 6-label classifiers are added as optional experiments. Actual saved-audio tests on 215 speakers found Korean top-1 recall of 15/30 (possible Wav2Vec2 training overlap) and 0/30; external Mandarin recall was 23/125 and 6/125. These results do not justify a nationality detector or a reliable L1 claim. DistilHuBERT is explicitly comparison-only, without native-English/unknown support. Wav2Vec2 8-bit failed the predefined fidelity limits, so its float32 export ships; DistilHuBERT's smaller quantized export passed those limits. Original-version inference reproduces all 90 top labels per model. See the [full L1 evidence and limits](l1-accent-check.md). The original pronunciation/regional decisions below and frozen references are retained.

## Historical v1.2.0 decision

Ship **Pronunciada 1.1.7 / ZIPA small q4** for reference-text word/phone feedback,
and **CommonAccent ECAPA, exported to ONNX**, for the optional Accent explorer.
Keep **E16 Phone-Level Accentedness Scorer** as a research-only American-phone
comparator. There is no single verified model that answers all three tasks.

The selected checkpoints, source revisions, thresholds, reference-file hashes and
promotion rules are frozen in [baseline.json](../benchmarks/model-selection-2026-12-05/baseline.json).
Model outputs are a baseline for comparing changes, **not ground truth**.

| Task | Selected model | Actual evidence | Product role |
| --- | --- | --- | --- |
| Word/phone acceptability | Pronunciada 1.1.7, ZIPA q4 | 250 clips, 125 Mandarin-L1 speakers, 1,558 human-rated words. Sentence r .800; word-error P/R 43.5/62.2% | Bundled, offline; flags invite replay |
| Supported English accent family | CommonAccent ECAPA | Same-prompt 30 US, 30 UK, 30 Korean-L1 humans; 55/60 US/UK family classifications correct on first 10 seconds | Bundled, offline; top 3 candidates only |
| American phone native-likeness | E16 | All 90 fixed prefix crops completed. US-vs-UK AUROC .844; US-vs-Korean-L1 .888 | Research comparison only; no deployment license established |

These metrics have different targets and cannot be used as a single leaderboard.
SAA speaker metadata is a **background proxy**, not an expert rating of perceived
accent strength. E16 AUROC measures group ranking here, not phone-scoring accuracy.
The cohorts were already examined during development and selection; these are
regression references, **not a new blind validation**. None establishes reliable
nationality inference or scoring accuracy for Korean learners.

## Why these models

The pronunciation engine already provides a usable sentence API, alignment,
word/phone results, audio-quality handling, permissive redistribution and a small
offline Mac runtime. The seven-configuration [word benchmark](open-source-comparison.md)
showed Phonoryx context/temporal adapters had better word-flag F1 on that corpus
(.644/.641), but their scores did not track US accent on the separate human cohort.
They also lack the same complete sentence/quality API and have separate model
terms. Their stronger word result remains a useful research comparator; it does
not establish a better American-accent model.

CommonAccent explicitly classifies 16 English accent categories and its checkpoint
is marked MIT in the [upstream model card](https://huggingface.co/Jzuluaga/accent-id-commonaccent_ecapa).
Its raw classifier output is a **cosine ranking**, despite a wrapper docstring's
probability terminology. The UI therefore shows ordinal candidates, never an
American percentage, nationality, ethnicity, or “native speaker” verdict.

Full recordings yielded 54/60 US/UK family matches (90.0%, Wilson 95% CI
79.9–95.3%); first 10 seconds yielded 55/60 (91.7%). Short 4–6 second prefixes
yielded only 47/60 (78.3%). These small, related samples do not establish a
significant advantage for 10-second audio. They justify avoiding very short input.
The app accepts **10–30 seconds**, with a front/back 10-second label comparison
when the recording is at least 20 seconds. That comparison reports observed
stability, not calibrated confidence.

**Korean and unknown are absent from the 16 classes.** On the full recordings,
21/30 Korean-L1 speakers were forced into the US class. This is not evidence they
have a native US accent. Unsupported accents can receive any existing label, and
the UI states this beside every result. The other 14 categories have not received
a class-by-class independent accuracy test here.

The ONNX port uses the exact frontend constants and frozen source revision
`14bebf44b7e7a34204d0acc2c897935945fb5c51`. All **270/270** original top labels
matched across whole/first-10-second/prefix views; maximum absolute cosine
difference was **0.000005603**. This verifies export fidelity, not task accuracy.
See [equivalence evidence](../benchmarks/model-selection-2026-12-05/onnx-equivalence.json).
Training tools and Torch are not needed in the distributed runtime. Model weights
and notices are checksum-verified during build and bundled; evaluation audio is not.

## New candidates screened

| Candidate | What was actually checked | Decision |
| --- | --- | --- |
| [E16](https://huggingface.co/Aviadara/phone-accentedness-scorer) | Actual 90-prefix inference, pinned checkpoint and source; 48 official en-US gruut phones; CPU 4 threads | Closest research target for American phone quality, but explicit reusable code/weight license unestablished; challenge validation has speaker/prompt overlap |
| [AccentScore](https://huggingface.co/wiftwift/accent-scorerer) | Published model/data/terms review; no new inference | Four accent classes, research terms; SAA training creates contamination risk on our SAA reference |
| [OpenPA](https://huggingface.co/spaces/fuann/openpa) | Source and explicit weight license reviewed; no new inference | Custom noncommercial research weight license forbids redistribution; not eligible for this installer |
| [oollim](https://github.com/cburst/oollim) | Source/model stack and license reviewed; no inference | Nonproduction source-available terms and paid production license; multiple large encoders; unsuitable default free public app |

Do not describe license-screened candidates as measured accuracy failures.
Additional Korean-L1 classifiers were also screened: a model trained on SAA would
contaminate this reference, and a small L2-ARCTIC classifier explicitly warns of
speaker memorization. Neither supplies a validated nationality feature.

E16 mean scores were US 82.59, UK 77.01, Korean-L1 73.18. Speaker-bootstrap 95%
intervals for its group-ranking AUROC were .740–.936 (US/UK) and .794–.956
(US/Korean-L1). All 90 outputs, phone scores and warnings are preserved in
[e16.json](../benchmarks/model-selection-2026-12-05/e16.json); the exact source
and checkpoint hashes are in the frozen baseline. These scores are not shown in
the app. No unpublished challenge data or E16 weights are redistributed.

## Reproduce and compare a future model

Prepare the original private evaluation audio using the instructions in
[the word comparison](../benchmarks/comparison-2026-12-05/README.md) and
[the accent evaluation](../benchmarks/american-accent-2026-12-05/README.md).
After `pnpm setup:model`, run:

```sh
.venv-model/bin/python scripts/run-reference-benchmark.py --out benchmarks/runs/my-check.json
```

The command verifies frozen reference/data hashes, runs the selected engine on all
250 fixed learner clips and the portable accent engine on all 90 first-10-second
recordings, retains failures and quality rejections, and writes a new file. It does
not overwrite the baseline. The [production rerun](../benchmarks/model-selection-2026-12-05/production-rerun.json)
also reports app quality-gate coverage separately from raw classifier results.
In that rerun, raw inference succeeded on 90/90; the app accepted 89/90 and
rejected one UK recording for audio quality. Accepted US/UK family results were
54/59 (91.5%), or 54/60 if the rejected case is counted as an unsuccessful answer.
The ungated classifier's 55/60 must not be presented as app-wide coverage.
For E16, the isolated Python 3.11 environment and source/checkpoint are required;
`scripts/screen-accentedness.py` records every phone output and the frozen package
list. It is optional and not part of building the app.

Promote a future model only after a **new speaker-disjoint Korean learner set**
with human word/phone annotations and perceived American-accent ratings, plus
background-matched US/UK controls, noise/length checks, failure coverage, licensing
and offline Mac resource checks. Keep that holdout separate from model selection.
