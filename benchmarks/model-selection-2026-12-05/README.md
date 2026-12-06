# Frozen model-selection reference

[Decision, candidate screening and limitations](../../docs/model-selection.md).
[Immutable checkpoint/configuration and reference-file hashes](baseline.json).

Selected for the app: Pronunciada 1.1.7 / ZIPA q4 for word/phone feedback, plus
CommonAccent ECAPA ONNX for supported accent-family exploration. E16 is a
research-only American-phone comparator, not a bundled or deployment-licensed model.

- [production-rerun.json](production-rerun.json): all 250 fixed human-rated learner
  clips and 90 real-speaker first-10-second accent recordings. Sentence r .80039,
  MAE 6.98024/100; word-error P/R .43523/.62222. Accent raw 90/90 successful,
  55/60 US/UK family matches; app quality gate accepted 89/90, accepted native-family
  matches 54/59. Rejected input is retained, not silently removed.
- [e16.json](e16.json), [summary](e16-summary.json): actual 90/90 prefix inference,
  every phone score and warning. Group-ranking AUROC US/UK .84444, US/Korean-L1
  .88778; these are not scoring accuracy against expert accent-strength labels.
- [onnx-equivalence.json](onnx-equivalence.json): 270/270 original/export top labels
  match, maximum absolute cosine difference .000005603.
- [source](source-accent-runtime.json) and [frozen](frozen-accent-runtime.json):
  seven real worker requests each, including invalid audio and recovery. Frozen
  execution also repairs an interrupted model cache from the verified bundle.

No raw audio or third-party weights are in this directory. The already examined
SAA90 and SpeechOcean250 are development regression references, not a new blind
holdout. SAA group labels describe background proxies, not actual nationality or
expert perceived accent. Korean/unknown are unsupported classifier classes.

Prepare the private source audio using the linked original benchmark instructions,
then run with the production Python environment:

```sh
.venv-model/bin/python scripts/run-reference-benchmark.py --out benchmarks/runs/new-check.json
```

The command refuses to overwrite an existing result and verifies frozen inputs.
Use new speaker-disjoint human-rated data before claiming a new model improves
American-accent or Korean-learner quality. Do not use baseline predictions as gold.
