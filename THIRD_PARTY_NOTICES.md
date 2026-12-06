# Third-party notices

- Electron and React: MIT licenses; see their installed distributions.
- Lucide icons: ISC license, https://lucide.dev/license.
- Zod, Vite, esbuild and the development test tools retain their original licenses.
- Nunito, DM Sans and Noto Sans KR fonts: SIL Open Font License 1.1. Distributed through Fontsource; original license files accompany each font package.
- Samantha is a macOS system voice and is not redistributed by this repository. Integration tests generate temporary example speech on the host Mac.
- Version 1.1.0 uses no cloud speech service. Historical Azure labels may be retained only to read older local journals.
- Pronunciada 1.1.7 is bundled: code Apache-2.0, with separate licenses for dictionaries/calibration. Full LICENSE and NOTICE are preserved under `model/licenses` and the standalone runtime's distribution metadata.
- ZIPA (Zhu et al., https://github.com/lingjzhu/zipa), `anyspeech/zipa-small-crctc-500k`, CC BY 4.0. The q4 model is an attributed modified version prepared by Pronunciada, with 4/8/16-bit stored weights. The exact source and SHA-256 are in `model/manifest.json`. Noncommercial ZIPA variants are not used.
- CPython, NumPy, ONNX Runtime, kaldi-native-fbank, libsndfile/CFFI and their licenses accompany the bundled runtime. PyInstaller's bootloader exception permits distribution of applications with their own license.
- SpeechOcean762 (Zhang et al., Interspeech 2021), https://www.openslr.org/101/, CC BY 4.0 per the original corpus. The Hugging Face `mispeech/speechocean762` mirror labels its release Apache-2.0. Only derived predictions and metadata are published here; raw evaluation audio is not bundled or committed. The evaluation split was not used to fit this app.
- The UI design board and selected application icon were generated with the built-in image generation tool. The exact prompts are recorded in `design/prompts.md`.
- The optional research benchmark references OpenPronounce 1.1.0 (AGPL-3.0-or-later) and Phonoryx (MIT code; separate FunASR Model Open Source License Agreement 1.1 for the base model and research heads). Their packages and weights are not included in the Sayday application or this repository. The Phonoryx sentence adapter follows the algorithm in its `benchmarks/evaluate_release.py`; pinned source commits and individual model terms are recorded in `benchmarks/comparison-2026-12-05/provenance.json` and `docs/open-source-comparison.md`.
