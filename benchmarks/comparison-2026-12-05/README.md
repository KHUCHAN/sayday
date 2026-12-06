# Real open-source pronunciation comparison

Read the [Korean findings and limitations](../../docs/open-source-comparison.md).
`summary.json` contains full-coverage, common-word, speaker-bootstrap and descriptive
age-subgroup results. Each engine JSON retains every attempted recording, including
failures. `challenges/` contains separate functional probes without fabricated human
labels. `provenance.json` pins source commits, model revisions and SHA-256 values.

## Reproduce on macOS arm64

Run from the repository root. Python 3.12 is required for the two isolated research
environments; use the existing `.venv-model` setup for Pronunciada. The application
does not require these research environments. No API account/key is required.

```sh
pnpm setup:model
.venv-model/bin/python -m pip install -r benchmarks/comparison-2026-12-05/pronunciada-requirements.txt
mkdir -p benchmarks/vendor benchmarks/cache benchmarks/private
git clone https://github.com/OpenPronounce/OpenPronounce.git benchmarks/vendor/openpronounce
git -C benchmarks/vendor/openpronounce checkout d1be23a959205150433f8282983b7251fa62c9ec
git clone https://github.com/zhihz/Phonoryx.git benchmarks/vendor/phonoryx
git -C benchmarks/vendor/phonoryx checkout e875968163e20fd411415ae31d90afed6c31f143
python3.12 -m venv .venv-bench-openpronounce
.venv-bench-openpronounce/bin/python -m pip install -r benchmarks/comparison-2026-12-05/openpronounce-student-requirements.txt
python3.12 -m venv .venv-bench-phonoryx
.venv-bench-phonoryx/bin/python -m pip install -r benchmarks/comparison-2026-12-05/phonoryx-requirements.txt
.venv-bench-openpronounce/bin/python scripts/download-comparison-models.py
.venv-bench-phonoryx/bin/python benchmarks/vendor/phonoryx/scripts/install_research_heads.py --output benchmarks/cache/phonoryx-heads
curl -fL 'https://huggingface.co/api/datasets/mispeech/speechocean762/parquet/default/test/0.parquet' -o benchmarks/private/speechocean762-test.parquet
```

Check the dataset SHA-256 against `provenance.json`. The original sample selection
is committed in `../local-1.1.7/predictions.json`; do not resample or substitute gold
pronunciation variants. Run sequentially to avoid competing CPU workloads:

```sh
.venv-model/bin/python scripts/compare-models.py --engine pronunciada
.venv-bench-openpronounce/bin/python scripts/compare-models.py --engine openpronounce-student
.venv-bench-openpronounce/bin/python scripts/compare-models.py --engine openpronounce-teacher
.venv-bench-phonoryx/bin/python scripts/compare-models.py --engine phonoryx
.venv-model/bin/python scripts/summarize-comparison.py
.venv-model/bin/python scripts/prepare-challenges.py
.venv-model/bin/python scripts/compare-models.py --engine pronunciada --suite challenges
.venv-bench-openpronounce/bin/python scripts/compare-models.py --engine openpronounce-student --suite challenges
.venv-bench-openpronounce/bin/python scripts/compare-models.py --engine openpronounce-teacher --suite challenges
.venv-bench-phonoryx/bin/python scripts/compare-models.py --engine phonoryx --suite challenges
.venv-model/bin/python scripts/summarize-comparison.py
```

`prepare-challenges.py` requires access to the host macOS speech service and asserts
that generated speech is nonempty and has a usable waveform. In a restricted
environment this service can return an empty file without a nonzero exit status.
The actual successful probe manifest/hash is recorded. Different host voice versions
may generate different audio, so compare hashes before interpreting a rerun as exact.

The baseline environment also needs `pyarrow` and `scipy` from the recorded
`pronunciada-requirements.txt` for dataset reading/statistics. They are benchmark
dependencies, not extra application dependencies. Editable dependencies in the locks
pin public Git URLs and commits; the vendor checkouts above supply the matching
research-head assets and source references.
No raw corpus audio, downloaded weights or virtual environments are committed.

## Interpretation

Human error is accuracy <8/10. Phonoryx's <80 score threshold is illustrative and
predeclared, while the other configurations use the decisions documented in the
protocol. The Phonoryx sentence adapter follows its public evaluation implementation
using CMUdict phones generated from text, rather than the dataset's gold phones.
Its two unknown-word failures and missing sentence quality gate remain limitations.
Bootstrap intervals resample speakers, not individual words. The age subgroups are
descriptive follow-up statistics, not separate predeclared model-selection tests.

Upstream code/checkpoints retain their licenses. SpeechOcean762: Zhang et al.,
Interspeech 2021, [OpenSLR 101](https://www.openslr.org/101/), CC BY 4.0 original corpus;
[Hugging Face mirror](https://huggingface.co/datasets/mispeech/speechocean762).
