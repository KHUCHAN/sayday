# Actual US / UK / Korean-L1 accent check

[Korean findings](../../docs/american-accent-check.md). This is actual local
inference on 90 public human recordings of one fixed paragraph, not TTS.

- `protocol.md`: conditions fixed before inference; cosine-score correction made
  after source inspection and before inference.
- `selection.json`: 30 US, 30 UK, 30 Korean-L1 adult speakers, matching gender
  counts, fixed seed; public source URLs, hashes and background labels.
- `downloads.json`: all 90 source files retrieved and SHA-256 verified.
- `prefixes.json`: shared predicted 14-word crop boundaries/hashes and proof that
  English scores with/without the optional native head matched on the first item.
- `commonaccent.json`: all 16 raw cosine scores, top label and runtime for whole
  audio, first 10 seconds and the common crop. No fabricated accent probabilities.
- `pronunciada-*.json`, `openpronounce-*.json`, `phonoryx-*.json`: all attempted
  pronunciation outputs. All seven prefix configurations scored all 90 people.
- `summary.json`: counts, group means, AUROC, speaker bootstrap intervals and
  two explicitly different US/UK classification definitions.
- `boundary-sensitivity/`: six post-hoc, score-selected diagnostic examples, not
  an additional representative accuracy test or replacement for the primary run.
- `provenance.json`, `*-requirements.txt`: models, code versions and environments.

## Reproduce

Prepare the three pronunciation environments/checkpoints as in the
[previous comparison](../comparison-2026-12-05/README.md). The scripts reuse that
fixed configuration; no Azure account or API key is needed. From the repository
root, create a separate Python 3.12 environment:

```sh
python3.12 -m venv .venv-bench-accent
.venv-bench-accent/bin/python -m pip install -r benchmarks/american-accent-2026-12-05/commonaccent-requirements.txt
.venv-bench-accent/bin/python scripts/prepare-american-accent.py --model-only
.venv-bench-accent/bin/python scripts/prepare-american-accent.py
```

With the published `selection.json` present, preparation downloads the exact
frozen speaker cohort and verifies hashes without reselecting from a changing
archive. `--reselect` explicitly creates a new cohort and is not exact reproduction.
Original selection used official metadata, available FLACs, gender/age/background
filters and seeded sampling. Unrelated OSF listing pages timed out during discovery;
the final selector locates the complete English/Korean ranges only. No selected
recording download failed or was replaced after seeing a score.

Run heavy inference sequentially; network is blocked by the evaluation scripts:

```sh
.venv-model/bin/python scripts/check-american-accent.py --engine pronunciada
.venv-bench-accent/bin/python scripts/check-american-accent.py --engine commonaccent
.venv-bench-openpronounce/bin/python scripts/check-american-accent.py --engine openpronounce-student
.venv-bench-openpronounce/bin/python scripts/check-american-accent.py --engine openpronounce-teacher
.venv-bench-phonoryx/bin/python scripts/check-american-accent.py --engine phonoryx
.venv-model/bin/python scripts/summarize-american-accent.py
.venv-model/bin/python scripts/check-accent-boundaries.py --phase prepare
.venv-bench-phonoryx/bin/python scripts/check-accent-boundaries.py --phase score
```

The SpeechBrain model uses stock local YAML/classes and pinned weights. Direct
stock YAML loading avoids `from_hparams` trying to fetch a nonexistent optional
`custom.py` for a local directory. No model architecture/weight/label changes were
made. Classifier source returns cosine scores despite a wrapper probability
docstring; the saved values are not converted into percentages.

Full clips range 17.5–44.6 seconds. Some exceed the shipped app's 30-second input
limit; whole-clip results come from direct research inference. The 14-word crops
are all within the application limit and share a Pronunciada alignment dependency.
All quality warnings remain in the primary statistics. Phonoryx's sentence adapter
has no sentence quality gate; a zero warning count does not establish good audio.

## Attribution and scope

Weinberger, Steven H. (2015), *Speech Accent Archive*, George Mason University.
[Official source and license](https://accent.gmu.edu/download/), CC BY-NC-SA 4.0.
Evaluation only; no raw or derived audio, source dataset, or checkpoint is included
in this public repository or the application. Public speaker background metadata,
derived numeric predictions and reproduction code are published with attribution.

CommonAccent: Zuluaga-Gomez et al., Interspeech 2023,
[model](https://huggingface.co/Jzuluaga/accent-id-commonaccent_ecapa), MIT.
Other resources retain their individual terms. These experiments do not change the
Sayday application engine, UI or distribution license. Country/L1 are proxies,
not expert-rated accents; Korean-L1 speakers can speak US-like English. The closed
16-class model has no Korean/unknown class and does not grade native-like quality.
