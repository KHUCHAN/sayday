# Speech model decision

Researched against official documentation on December 5, 2026. No comparative accuracy benchmark or user-accent calibration was performed.

| Option | What it provides | Fit for this app |
| --- | --- | --- |
| Azure Pronunciation Assessment | Reference-based accuracy, fluency, completeness, pronunciation score, word errors and phoneme details | Selected for explicit feedback on short American English reading practice |
| OpenAI transcription models | Audio-to-text workflows and transcription metadata | Useful for a future conversation feature; not used to invent pronunciation scores from transcript similarity |
| macOS Samantha (`say`) | Locally generated US English example speech | Selected for example playback without a cloud key; not a pronunciation assessor |

## Contract implemented

The short-audio REST endpoint accepts **16 kHz, mono, 16-bit PCM WAV**. Pronunciation assessment must stay at or below **30 seconds**. Sayday records at most 28 seconds and validates imported audio at both the renderer and main-process boundary.

The request uses `en-US`, `format=detailed`, `HundredMark`, `Phoneme`, `Comprehensive`, and miscue detection. The reference sentence is sent verbatim. Hosts are restricted to a single Azure Cognitive Services resource origin. Redirects are rejected so the subscription key cannot be forwarded to a different host. Requests have a 25-second timeout. 401/403, 429, no-match, invalid scores, malformed JSON and transport failure all produce recoverable messages while retaining the current recording.

The provider adapter supports REST's direct score fields and nested assessment fields. Missing word/phoneme accuracy is displayed as unknown; missing aggregate scores reject the result. No missing result becomes a fabricated zero. Phonemes are labeled as model notation because REST output alphabets can vary; static Korean articulation guidance uses IPA.

Prosody is not requested or displayed. The app does not use a transcript-distance heuristic as an acoustic score. Korean tips are authored lesson guidance, not a claim that the model diagnosed a particular physical tongue position.

## Practical limitations

An Azure Speech resource, its endpoint/key, internet access and explicit consent are required for assessment. No resource was provisioned or charged during development. Actual service availability, subscription configuration and acoustic calibration must be verified with the intended resource and users. Test fixtures verify application behavior and request/response contracts, not real model quality.

Automated assessment can vary with microphone quality, background noise, reference text, and dialect. It is a practice aid. Pronunciation scores are not a measure of a person's intelligence, worth, or employability.

## Primary references

- [Azure short-audio REST and pronunciation assessment parameters](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-speech-to-text-short)
- [Using pronunciation assessment, model distinction and scores](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment)
- [OpenAI file transcription documentation](https://developers.openai.com/api/docs/guides/speech-to-text)
- [Electron safeStorage and platform semantics](https://www.electronjs.org/docs/latest/api/safe-storage)
- [Electron macOS media permission requirements](https://www.electronjs.org/docs/latest/api/system-preferences)
