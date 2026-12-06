# Free offline models

The user requires real pronunciation assessment without an account, API key or usage charge. Version 1.1.0 removes the Azure request path and credential UI from 1.0.0.

Selected: **Pronunciada 1.1.7 / ZIPA small q4**, CPU, four threads. It compares acoustic phone evidence with the expected sentence, rather than using transcript similarity as pronunciation. Code, calibrated data, weights, Python and native libraries ship with the app. The fixed backbone URL and SHA-256 are in [model/manifest.json](../model/manifest.json).

PyInstaller builds a standalone worker with ONNX Runtime, NumPy, kaldi-native-fbank and libsndfile. It uses private stdin/stdout, no HTTP server, and blocks Python network-connect/DNS requests. The main process validates WAV and output, times out requests, and stops the worker on quit. First-use model cache files go into writable user data rather than modifying the application bundle.

The upstream nativeness adjustment is disabled: clearer communication is the goal. The same configuration is used in our benchmark. Audio caching is bounded to one clip. No audio is used to train the model or stored in the journal.

## Meaning of feedback

- Sentence scores: predictions of expert scores, scaled to 0–100.
- Word/sound acceptability: estimated probabilities, shown as percentages, not the sentence score scale.
- Omission: an estimate that a reference word was not said; this can be wrong.
- Reference text is not presented as a recognized transcript. There is no free-speech ASR.
- Poor audio quality hides the aggregate score and excludes it from the progress average.
- These scores do not classify US versus UK accents or measure American-accent probability. The later [same-prompt accent check](american-accent-check.md) evaluates that separate question; the additional accent classifier is not bundled in v1.1.0.

Flags use acceptability below 0.60. On our held-out pilot this yielded 43.5% precision and 62.2% recall when human word accuracy below 8/10 is defined as an error. These are invitations to compare playback, not definitive corrections. Korean articulation tips are authored guidance, not physical diagnoses.

## Accent explorer — v1.2.0

The optional page adds **CommonAccent ECAPA ONNX**, with the pinned checkpoint,
frontend, labels and archive hashes in [accent-manifest.json](../model/accent-manifest.json).
It uses the same offline worker and existing NumPy/ONNX Runtime dependencies;
Torch and SpeechBrain are export-only tools. Build-time setup fetches a verified
archive, and the app bundles it with MIT/Apache notices. There is no runtime
download, account or payment.

Input is 10–30 seconds of English, 16 kHz mono after local decoding. Audio-quality
rejection yields no candidates. Valid results contain three ranked supported
accent families; numeric cosine scores remain internal. At 20+ seconds the model
also compares the first and last 10 seconds and reports consistency or variation.
It never outputs actual nationality, ethnicity, native-speaker status or a
calibrated American percentage. Korean/unknown are unsupported, so the closest
existing label can be misleading. See [selection, benchmark and limits](model-selection.md).

## Sources

[Pronunciada API and limits](https://github.com/moglearn/pronunciada), [ZIPA](https://github.com/lingjzhu/zipa), [upstream licensing audit](https://github.com/moglearn/pronunciada/blob/main/docs/LICENSING.md), [SpeechOcean762 official data](https://www.openslr.org/101/), [Hugging Face distribution](https://huggingface.co/datasets/mispeech/speechocean762).

Code is Apache-2.0; ZIPA weights are CC BY 4.0 and the q4 file is an attributed modified copy. Noncommercial ZIPA variants are not used. Bundled dictionaries/calibration retain their separate licenses and notices. Upstream benchmark claims do not replace [our measurements](performance.md).
