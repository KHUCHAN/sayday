# Model reselection and reference benchmark

This is a development/selection exercise using already examined public cohorts,
not a new blind test. A model baseline is a comparator, never ground-truth labels.

Screen for the actual product: free local Mac inference, identifiable checkpoint,
clear redistribution terms, real audio-to-output API, accent-family output kept
separate from phone correctness/native-likeness. Reuse the fixed SpeechOcean250
and SAA90 cohorts, original thresholds, source hashes and all failures. Do not
retune on these reference cohorts or collapse unrelated targets into one score.

Additional E16 research screen, declared before its first inference: exact source
commit 2211f19be4abc6cdfb7908eb9bbb34f9dcccb550, promoted checkpoint SHA
ead3144c82ab87ad9d6406511c6348a99c944a9f8ac1097756a6a61d78e80338.
Use the same 90 first-two-sentence crops, official en-US gruut phone generator,
Python 3.11, torch 2.12.1, transformers 5.14.1, CPU four threads. Preserve every
phone score, failure and fallback warning. Compare per-record mean phone score by
US/UK/Korean-L1 background and AUROC descriptively. There are no human American
accent-strength ratings in SAA; do not call these pronunciation scoring accuracy.
The E16 validation has speaker/prompt overlap and its deployment license is not
established, so this screen cannot promote it directly into the application.

Also review AccentScore, OpenPA and oollim's stated data/weight/software terms.
Do not label an unevaluated candidate as inferior in measured accuracy. Eliminate
ineligible production candidates without pretending they failed an inference test.

For the new accent-explorer feature, export the frozen MIT CommonAccent ECAPA
to ONNX with the exact frontend constants. Verify original vs portable output on
all 90 speakers and whole/10-second/common-prefix views before using it. Keep
top candidates as accent-family estimates, never nationality/ethnicity or a
calibrated American percentage. Unsupported accents remain an explicit limitation.
