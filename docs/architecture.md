# Architecture and workflow

```mermaid
flowchart LR
    A[Today or Practice] --> B[Listen to local example]
    B --> C[Record or import audio]
    C --> D[Decode and normalize locally]
    D --> E[Replay and self-review]
    E --> F[Save note and practice record]
    E --> G{Explicit cloud request?}
    G -->|Consent and credentials| H[Validated IPC to main process]
    H --> I[Decrypt key with OS-backed storage]
    I --> J[Azure pronunciation assessment]
    J --> K[Validate scores and word/phoneme details]
    K --> F
    F --> L[Atomic local journal]
```

## Boundaries

The renderer handles lesson presentation, local audio capture, client validation, decoding, waveform previews and playback. It has no Node access. A sandboxed preload exposes only named IPC methods; it never exposes the raw IPC event object. The main process checks the sender and frame URL, validates arguments with Zod, manages serialized local persistence, invokes macOS speech without a shell, and owns credentials and cloud HTTP.

Audio files are decoded through Web Audio, converted locally with OfflineAudioContext and encoded to canonical PCM WAV. RMS checks catch silent input. A recording is never saved alongside a journal entry. Captured tracks, object URLs, speech processes and timers are cleaned up as practice ends.

Settings, notes and scores use a versioned JSON format with bounded inputs and at most 1,000 sessions. Updates write a temporary file and rename it atomically. Corrupt files are moved to a recovery copy before any new file can overwrite the location. A single-instance lock prevents multiple processes competing for the same store.

## UI state

- Idle → requesting microphone → recording → decoding → review.
- Review → requesting assessment → success or recoverable failure.
- Review → saving → saved → next sentence.
- A permission failure offers OS settings and file import.
- Busy capture/assessment/save states prevent duplicate operations and cross-page navigation.
- Moving between sentence indices with an unsaved recording asks the learner to save or clear it.
- Leaving the practice studio releases unsaved audio. The UI states that only explicit saves are journaled.

## Deployment

The packaged app has no local HTTP server and no remote frontend content. Production assets load from the packaged ASAR. Development binds Vite to loopback only. The browser preview is deliberately separate from desktop data and credentials.
