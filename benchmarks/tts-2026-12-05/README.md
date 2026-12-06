# Actual small TTS comparison and production checks

See [the decision and limitations](../../docs/tts-comparison.md),
[fixed inputs](protocol.json), [pinned model files/hashes](assets.json),
[summary](summary.json), and [same-text listening samples](samples).

Five engines each produced 23 saved WAV files: Samantha, Kokoro q8 Heart,
KittenTTS 2 Nano Serena, KittenTTS 2 Pico Eleanor, and Supertonic 3 F1.
The actual 115 outputs are stored locally in ignored `benchmarks/private/tts/`;
only representative synthetic samples are committed. These are **generated
examples**, separate from the real-human SAA/SpeechOcean evaluation corpora.

All five completed. The 18 ordinary lesson sentences contain 124 normalized words.
Whisper tiny.en reported 3 word differences for Samantha, 1 for Kokoro, 0 for
Nano, 2 for Pico and 0 for Supertonic. ASR can make its own mistakes; these are
not human pronunciation or naturalness scores. All transcripts, other probes,
normalization ambiguities and corrected setup mistakes remain visible.

Production ships **both Heart and Serena**, as requested after sample playback.
The portable BART replacement matches 210/210 original phone strings. Source and
standalone workers each pass 50 actual requests, including errors and recovery.
Production waveforms were re-transcribed independently, including slow playback.
Source and frozen audio use separate directories because some synthesis graphs
contain noise and regenerated waveforms need not have identical checksums.

Reproduction source: KittenML/KittenTTS
`c9b069436628a030165135e2d2570c210e3c74aa`; Supertonic
`1e9799e964ea4c0dad7cde993b65c3c813a7b373`. Clone these into ignored
`benchmarks/vendor/kitten-tts` and `benchmarks/vendor/supertonic`, then check out
those commits. Install the isolated [package snapshot](requirements.txt) with
Python 3.11; Torch and transformers are comparison/export tools, not app TTS
dependencies. Download the pinned Whisper tiny.en files at the revision in
`asr.json` into `benchmarks/cache/tts/whisper-tiny.en`. Then:

```sh
python scripts/prepare-tts-comparison.py
python scripts/compare-tts.py --model samantha
python scripts/compare-tts.py --model kitten-nano
python scripts/compare-tts.py --model kitten-pico
python scripts/compare-tts.py --model kokoro
python scripts/compare-tts.py --model supertonic
python scripts/compare-tts.py --model asr
python scripts/export-tts-models.py
.venv-model/bin/python scripts/check-voice-runtime.py
python scripts/compare-tts.py --model asr --production-only
```

Building the app uses the pinned model archive and production dependencies instead;
it does not require these comparison trees or raw human evaluation recordings.
