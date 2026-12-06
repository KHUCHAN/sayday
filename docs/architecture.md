# Offline architecture

```mermaid
flowchart LR
    A[Listen to macOS example] --> B[Record or import]
    B --> C[Local 16 kHz PCM WAV]
    C --> D[Validated Electron IPC]
    D --> E[Bundled worker: stdin and stdout]
    E --> F[ZIPA acoustic model and Pronunciada]
    F --> G[Word and phoneme feedback]
    G --> H[Replay and retry]
    G --> I[Save scores and note locally]
```

The sandboxed renderer handles lessons, capture, decoding and playback. Main checks sender/frame and bounds, invokes macOS speech without a shell, and owns the worker and journal. There is no remote frontend, paid API, credential store or audio upload.

The standalone runtime ships outside ASAR. First use copies its model cache into writable user data; requests reuse one initialized scorer and at most one cached clip. Python network calls are blocked. Initialization and inference have timeout limits; worker exit rejects outstanding requests and permits retry. Overlapping assessments are rejected and the worker stops on app quit.

Storage version 2 retains up to 1,000 journal entries, never audio. Version 1 journals migrate without loss, while old endpoint/key/consent fields are removed. Historical provider labels remain readable. Atomic writes, a single-instance lock and recovery copies protect records.

Busy capture/assessment/save states lock conflicting actions. Permission and silence errors offer file import. Unsaved sentence navigation asks the learner to save or clear audio. Low-confidence colors mean “compare this again,” not “you definitely pronounced it incorrectly.”
