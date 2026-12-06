# Small offline example voices — actual synthesis comparison

Sayday v1.2.0 replaces macOS Samantha with **Kokoro Heart** and **KittenTTS 2 Nano
Serena**. Choose either in **Settings → 예문 목소리**, preview it, then save. The
selection survives restart and applies to lessons, sound examples, Accent explorer
and custom English sentences. Both work offline without an account or usage fee.
They are synthetic examples, not recordings of a human pronunciation teacher.

## What was actually saved and checked

Five engines each generated the same **23 inputs**: the app's 18 lesson sentences,
four additional inputs covering names, time, money and connected speech, plus the
first sentence at speed .72. All **115 generated WAV files** are retained locally
in ignored `benchmarks/private/tts/`; representative synthetic listening samples,
not archive recordings, are [published here](../benchmarks/tts-2026-12-05/samples).
The [protocol](../benchmarks/tts-2026-12-05/protocol.json) fixes texts and voices;
[assets.json](../benchmarks/tts-2026-12-05/assets.json) records source revisions,
file sizes and checksums. No paid speech service was used.

| Engine and tested voice | Acoustic ONNX weights | Warm median synthesis | Lesson ASR word differences / 124 words |
| --- | ---: | ---: | ---: |
| Existing Samantha | macOS system voice | 528 ms | 3 |
| Kokoro 82M q8, af_heart | 92.4 MB | 207 ms | 1 |
| KittenTTS 2 Nano int8, Serena | 17.4 MB | 99 ms | 0 |
| KittenTTS 2 Pico int8, Eleanor | 8.0 MB | 49 ms | 2 |
| Supertonic 3, F1, five steps | 398.1 MB | 395 ms | 0 |

All 23 inputs per engine completed with finite audio. Timings use four CPU threads
on the development M5 Pro, sequential engine runs, excluding initialization and
the first call from the warm median. Voice, engine and frontend differ, so this
does not isolate an architecture effect. First use includes loading the English
frontend and weights and takes seconds. Weight size excludes voice styles, English
lexicon/POS assets, libraries and the rest of the app; it is **not installer size**.
No GPU inference was used. [All numeric results](../benchmarks/tts-2026-12-05/summary.json).
Some synthesis graphs use noise, so repeated waveforms need not match bit for bit.
Source and frozen runs use separate audio directories; ASR is tied to each saved
source waveform's checksum, rather than a later regenerated file.

Whisper tiny.en, pinned revision `87c7102498dcde7456f24cfd30239ca606ed9063`,
independently transcribed each saved waveform on CPU. The reported differences use
its English text normalizer and word edit distance. They are a **fallible reading
intelligibility proxy**, not expert pronunciation ratings, human preference, or
naturalness/MOS. Zero differences does not mean perfect speech. The time/date
probe exposes normalization ambiguity across all voices; full transcripts and all
23-input counts remain in [asr.json](../benchmarks/tts-2026-12-05/asr.json).
Do not use this small set for a general TTS accuracy claim.

The initial Pico request mistakenly named a voice that model does not support;
the configuration was corrected before synthesis. An initial ASR pass used a
removed normalization API; all files were re-transcribed after fixing it. Both
setup-error records are retained and are not counted as model inference failures.

## Selected production integration

The user chose to keep **both** Heart and Serena after receiving same-text audio
samples. Heart is the default; Serena is the smaller acoustic model. This is a
product choice, not a claim that our automated proxy proves either sounds best.
Supertonic's larger footprint and additional Open RAIL-M terms were unnecessary
for this two-voice feature; Pico's smaller size remains an option for future work.
Only the selected two models are bundled.

Production uses NumPy, ONNX Runtime, Misaki's English lexicon/POS frontend and
CMU-first fallback. The tiny BART fallback is exported to encoder/decoder ONNX:
**210/210 word outputs match a freshly loaded original model**, including dynamic
lengths and names. This checks export fidelity, not whether a guessed proper name
is correct. [Evidence](../benchmarks/tts-2026-12-05/g2p-equivalence.json).
Torch, transformers, espeak and voice cloning are not required or bundled for TTS.

The source and standalone runtime each pass **50 actual requests**: both voices
on all example inputs and slow speed, invalid voice/non-English/symbol-only
rejection, then successful recovery. [Source evidence](../benchmarks/tts-2026-12-05/source-voice-runtime.json),
[standalone evidence](../benchmarks/tts-2026-12-05/frozen-voice-runtime.json).
The production outputs were re-transcribed too: Heart retained 1/124 lesson word
differences and Serena 0/124. [Production ASR](../benchmarks/tts-2026-12-05/production-asr.json).
No model responses were mocked. The real Electron tests verify both previews,
saved selection, full restart, cancellation before playback and recovery; the
packaged `.app` verifies both models and the saved choice as well.

Voice generation has its own worker process, so stopping a long request kills
only that synthesis. A concurrent real pronunciation assessment is verified to
finish successfully. Cancellation during initialization also settles promptly,
and stale worker output cannot affect the next request.

A separate single synthetic prompt was passed through the accent classifier;
its closest class was Canada for both voices, with US among the candidates.
That classifier frequently confuses US/Canada on real humans too. This cannot
certify or reject an American teaching voice or measure its naturalness.
[Exact output and waveform hashes](../benchmarks/tts-2026-12-05/reference-voice-accents.json).
The app does not claim that any voice is a perfect native-accent reference.
Physical microphone and speaker acoustics remain unverified in this environment.

## Distribution and reproduction

Both selected model distributions are marked Apache-2.0. Original model cards,
licenses, source/file hashes and the modified ONNX frontend are preserved in
[tts-manifest.json](../model/tts-manifest.json), [model/licenses](../model/licenses)
and the bundled runtime notices. Kitten's normalization/fallback code is adapted
with source attribution. CMUdict, Misaki, spaCy and its English model retain their
own notices. Supertonic is comparison-only; its Open RAIL-M weights are not bundled.
No evaluation human audio or third-party private voice prompts are redistributed.

For a normal build, `pnpm setup:model` downloads the pinned voice archive and
English model **at build time**. The installer includes them; there is no runtime
download or system-voice fallback. Generated playback files are private temporary
files removed after completion or cancellation, and are never saved in the journal.

For the separate research comparison, use the pinned source trees and isolated
Python environment, then `scripts/prepare-tts-comparison.py` and
`scripts/compare-tts.py --model <engine>`. After all five synthesis runs, use
`--model asr`. `scripts/export-tts-models.py` verifies the portable frontend;
`scripts/check-voice-runtime.py` checks actual application worker output, with
`--runtime model-runtime/sayday-model/sayday-model` for the standalone build.
