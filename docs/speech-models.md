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

## Accent explorer — v1.4.0

**Voxlect Small FP32 ONNX** replaces the v1.2–1.3 CommonAccent default. The
checkpoint, source revisions, licenses, archive SHA and exact labels are in
[voxlect-manifest.json](../model/voxlect-manifest.json). The published ~362 MB
checkpoint becomes a 352.01 MB encoder/head with trained LoRA folded in; no
training occurs. Runtime dependencies remain NumPy and ONNX Runtime, with no
Torch, Transformers or additional Whisper download. The installed app downloads
nothing and needs no account or API key.

Input is 10–30s English, 16 kHz mono. 10–15s uses one window; longer recordings
use first/last15s windows, covering all samples and combining mean logits. Quality
checks run on the whole recording and each long-input window. Unusable windows
are omitted with an explicit partial-result message; no usable speech yields no
candidates. The UI exposes only three ranked broad families and consistency,
not softmax percentages or nationality. East Asia combines Korean/Mandarin/etc.;
North America includes US/Canada. Other is not an unknown detector.

The FP32 port preserved all 339 accepted human top-1/top-3 sets; both Q8
candidates failed declared equivalence thresholds. See [native evaluation](voxlect-small-check.md)
and [production integration](voxlect-integration.md). Voxlect weights are marked
OpenRAIL with **no commercial use** in the original card; source retains its
Responsible AI Source Code 1.1 terms. Full original notices ship with the model.
App MIT does not relicense these assets.

## Sources

[Pronunciada API and limits](https://github.com/moglearn/pronunciada), [ZIPA](https://github.com/lingjzhu/zipa), [upstream licensing audit](https://github.com/moglearn/pronunciada/blob/main/docs/LICENSING.md), [SpeechOcean762 official data](https://www.openslr.org/101/), [Hugging Face distribution](https://huggingface.co/datasets/mispeech/speechocean762).

Code is Apache-2.0; ZIPA weights are CC BY 4.0 and the q4 file is an attributed modified copy. Noncommercial ZIPA variants are not used. Bundled dictionaries/calibration retain their separate licenses and notices. Upstream benchmark claims do not replace [our measurements](performance.md).
