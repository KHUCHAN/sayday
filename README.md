# Sayday ☀︎

**A little clearer, every day.** A friendly American English pronunciation studio for Mac, with Korean coaching.

![Sayday desktop](output/playwright/01-today.png)

Sayday turns everyday moments—ordering coffee, introducing yourself, speaking in class, and interviewing—into short practice sessions. Listen, record, compare, and try again. Your accent and voice are yours; the goal is clearer communication.

## Get the Mac app

Download the Apple Silicon build from [Releases](https://github.com/KHUCHAN/sayday/releases). Open the DMG and drag **Sayday** to Applications, or unzip the app. This initial community build has no Apple Developer ID signature or notarization. macOS may require **System Settings → Privacy & Security → Open Anyway** after your first attempt to open it. Only open a build you trust.

For immediate local use, the built app is also in `release/mac-arm64/Sayday.app` after packaging. Intel Mac builds can be produced from source on an Intel Mac; only Apple Silicon has been validated here.

## Practice

1. Choose **Today** or a topic in **Practice**.
2. Listen to the example at a comfortable speed. Examples use macOS's Samantha voice.
3. Record a short sentence. Click stop, or press Space while recording. Recordings stop automatically at 28 seconds.
4. Play your recording and compare it with the example. Korean tips explain tongue and lip position.
5. Optionally request model feedback, add a note, and save the practice.

If microphone permission is denied, use **음성 파일 가져오기** (Import audio). WAV, MP3, M4A and browser-supported audio formats work, from 0.5 to 30 seconds and up to 20 MB. The app decodes and normalizes the recording locally to 16 kHz mono PCM WAV. Silent audio produces a recoverable error.

**No account or API key is needed for listening, recording, self-review, notes, and progress.** Numeric pronunciation scores require an Azure Speech resource you connect yourself. No demo scores or pre-populated streaks are shown.

## Optional pronunciation model

Sayday uses **Azure Pronunciation Assessment** for scripted American English. It returns pronunciation, accuracy, fluency, completeness, and word/phoneme feedback. Generic speech transcription is useful for recognizing words, but does not supply this same assessment contract. See [model research](docs/speech-models.md) for the choice and its limits.

In **Settings**:

1. Enter the resource endpoint from **Azure Portal → Speech resource → Keys and Endpoint**, for example `https://your-resource.cognitiveservices.azure.com`.
2. Enter its Speech API key. The desktop app encrypts it using Electron's OS-backed macOS Keychain storage.
3. Read and enable the audio-transfer consent, then save settings.
4. After a recording, press **모델 피드백 받기**. This sends only that recording and its reference sentence to the configured Microsoft endpoint. Azure charges may apply.

No Azure credentials are included. **Live Azure assessment has not been verified without a user-provided resource.** Provider handling is covered with contract tests; these fixtures are test-only. The app does not claim pronunciation calibration, learning outcomes, spontaneous conversation scoring, grammar scoring, or prosody scoring.

## Run from source

Requirements: macOS, Node.js 24 LTS or newer supported version, and pnpm 11.25.0. Use a standalone Node installation for development; app-bundled hardened Node binaries can reject native build dependencies.

```sh
pnpm install --frozen-lockfile
pnpm setup:desktop
pnpm dev
```

`setup:desktop` installs the official checksum-verified Electron distribution. On macOS it can use the system ZIP tool if hardened Node blocks Electron's native ZIP extractor.

```sh
pnpm build             # TypeScript + frontend + main/preload bundles
pnpm start             # Run the production build
pnpm test              # Provider, audio, validation, storage and calendar tests
pnpm test:integration  # Operate the real Electron app through Playwright
pnpm package:mac       # release/mac-arm64/Sayday.app on Apple Silicon
pnpm dist:mac          # DMG + ZIP
```

`pnpm dev:web` is an optional browser preview. It uses separate browser-local records and cannot access desktop credentials or cloud assessment. The desktop app is the supported delivery.

## Screens and workflow

| Screen | What you can do |
| --- | --- |
| Today | Start the next topic, see genuine daily/weekly activity |
| Practice | Search/filter six situations, practice 18 sentences, add your own sentence |
| Studio | Listen at two speeds, record/import, replay, request feedback, save a note |
| Sound lab | Explore /l/, /ɹ/, /θ/, /v/, /ɪ/–/i/ and stress with Korean explanations |
| My progress | Review saved sessions, real activity days, self-review vs model results |
| Settings | Set goals and speed, control cloud consent, export/delete records, remove the key |

The [imagegen design board](design/main-and-studio.png) guided the main page and studio. The selected icon is [app-icon.png](public/assets/app-icon.png). Final prompts and generation mode are in [design/prompts.md](design/prompts.md). Icons in the interface are Lucide; the speech illustration is implemented as responsive CSS.

## Privacy and storage

- No analytics, account, ads, or background audio upload.
- Audio exists only in the current practice session; leaving that studio or closing the app releases it. Playback URLs are revoked and microphone tracks are stopped.
- Up to 1,000 recent sentence/score/note records are stored in `~/Library/Application Support/Sayday/practice.json`. Session records are local plaintext; the API key is separately encrypted in the same file using OS-backed storage.
- Export includes sessions, notes and scores, but no key or settings. Delete has a confirmation and affects practice records only. Key removal is a separate action.
- The Microsoft service's own policies apply when you explicitly request cloud assessment. Read its [Speech data privacy guidance](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-to-text-data-privacy-security).
- File writes are serialized and atomic; unreadable data is retained as a recovery copy rather than overwritten.

## Engineering and validation

React + TypeScript + Vite, with a sandboxed Electron renderer and a narrow, validated IPC bridge. Credentials and network calls remain in the main process. The renderer cannot invoke arbitrary shell commands or choose arbitrary network hosts. The native `say` invocation uses fixed arguments without a shell. New windows, remote navigation and unrelated permissions are denied.

See [testing evidence](docs/testing.md), [architecture](docs/architecture.md), and the [release checklist](docs/releasing.md). Automated accessibility checks cover WCAG A/AA rules detectable by axe, supplemented by screenshot and responsive layout checks; they are not a claim of full accessibility conformance.

## License

MIT. Fonts use their distributed SIL Open Font License; third-party dependency licenses remain with their owners. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
