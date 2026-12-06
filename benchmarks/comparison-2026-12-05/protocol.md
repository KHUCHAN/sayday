# Comparison protocol (declared before comparison inference)

Use exactly the 250 test indices in `../local-1.1.7/predictions.json`: two recordings
per held-out speaker, 125 speakers, seed 20261205. The dataset and baseline hashes
are in the original summary. No fitting, test-driven threshold search or exclusions
based on ratings. CPU, four intra-op threads, sequential engine runs. Downloads and
installation are outside inference timings. Report failures, token coverage and
quality/retry warnings; no silent dropping of difficult recordings.

Primary task: full recording plus reference sentence, returning word feedback.
Human error is word accuracy <8/10. Exact normalized positional token matches are
scored, consistent with the existing baseline. Also report the common matched set
across sentence engines. Precision, recall, F1 and false-positive rate use native
word flags. Correlation/AUC use continuous scores only when available. No model's
probability is called an accuracy percentage. Sentence total correlation and MAE
are evaluated separately. Speaker-cluster bootstrap confidence intervals are used
for the final comparison.

Configurations:

- Pronunciada 1.1.7 ZIPA q4: existing `prob <0.6`, and coaching `careful`/`balanced`.
  Coaching marks a word for `mispronounced_word` or `missing_word`; delivery-only
  advice (pauses, rate, stress) is not a segmental word-error prediction.
- OpenPronounce 1.1.0: original large phone recognizer and distilled English student.
  Use its documented `acoustic=False, transcription=False, prosody=False` mode:
  upstream states trained scores and word reports are unchanged by these switches.
  This avoids online TTS, redundant ASR and pitch contours and measures the actual
  scoring path. Retain native `mispronounced`/`missing` flags. Pin snapshots and hashes.
- Phonoryx: context-v1 and temporal-v2b. First attempt the same sentence API. Source
  inspection says its supervised scorer accepts only one word. Further inspection
  before inference found `benchmarks/evaluate_release.py` already implements full
  sentence feature extraction and per-word head evaluation. Reuse that algorithm
  in a benchmark adapter, generating reference phones with CMUdict (first variant)
  from the reference text, never with human annotated phones or boundaries. Record
  unsupported stock sentence API behavior and do not invent sentence total scores.
  Report word score correlation/AUC; an illustrative <80/100 flag is fixed here,
  not an upstream validated error-detection threshold. Native score withholding
  is not implemented for sentences, another limitation of this research adapter.
  Both heads see the same full recordings and predicted alignments. No word crops
  or dependencies on Pronunciada segmentation are necessary.

All candidates must run real inference on the Mac. Checkpoint/source provenance,
dependency versions and actual errors are saved. Record peak process RSS (including
dataset loading) and first/warm per-record latency; these are not GUI latency.
No Korean-accent accuracy claim: this corpus is Mandarin L1 and includes children.
This is a 250-recording in-domain pilot; the scorers were trained/calibrated using
this corpus's train split. No production engine change is implied by this benchmark.

Functional probes, separate from human-accuracy statistics: generate one fixed
macOS Samantha recording, "Could I get a small coffee, please?". Evaluate it against
the correct text, a single substitution (tea), and an unrelated sentence. Evaluate
four seconds of digital silence and seeded Gaussian noise too. Record all outputs,
warnings and errors. These synthetic probes check failure behavior and mismatch
handling; they cannot establish Korean-accent accuracy. No human labels are
fabricated for these probes.
