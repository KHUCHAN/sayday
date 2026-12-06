# Offline architecture

Since v1.4.0, the default accent path uses Voxlect Small under a separate hash-verified `voxlect` namespace. NumPy reproduces the Whisper frontend; ONNX Runtime runs the encoder and classifier on four CPU threads. 10–15s uses one window; >15–30s uses first/last15s (full coverage), per-window quality checks and mean logits. If only one window is usable the UI explicitly says so; no usable windows yields an error. The assessment worker drops the cached Voxlect session when switching to L1 and vice versa. The old CommonAccent adapter/manifest remain for historical research; its weights and manifest are no longer bundled. The shared input gate is still imported from the accent module.

Since v1.3.0, `voice:l1` validates a fixed model ID plus bounded PCM WAV, then uses the same global assessment busy guard and private assessment worker as pronunciation/regional accent. Both L1 encoders are bundled as hash-verified ONNX under the disjoint `l1` cache namespace. They initialize lazily; switching drops the previous L1 session before loading the next. The runtime downloads nothing. Their output schema exposes only three supported ranked labels, never nationality or calibrated confidence. Invalid quality inputs return no candidates. The renderer clears results when the input/model changes. See [measured limitations](l1-accent-check.md).

```mermaid
flowchart LR
    A[Listen to local neural example] --> B[Record or import]
    B --> C[Local 16 kHz PCM WAV]
    C --> D[Validated Electron IPC]
    D --> E[Bundled worker: stdin and stdout]
    E --> F[ZIPA acoustic model and Pronunciada]
    D --> J[Optional accent request: 10–30 sec]
    J --> E
    E --> K[Voxlect ONNX and NumPy Whisper frontend]
    K --> L[Ranked supported accent families]
    L --> H
    F --> G[Word and phoneme feedback]
    G --> H[Replay and retry]
    G --> I[Save scores and note locally]
```

The sandboxed renderer handles lessons, capture, decoding and playback. Main checks sender/frame and bounds, invokes macOS speech without a shell, and owns the worker and journal. There is no remote frontend, paid API, credential store or audio upload.

The standalone runtime ships outside ASAR. First use copies its model cache into writable user data; requests reuse one initialized scorer and at most one cached clip. Python network calls are blocked. Initialization and inference have timeout limits; worker exit rejects outstanding requests and permits retry. Overlapping assessments are rejected and the worker stops on app quit.

The optional accent model is initialized lazily and shares the global assessment
guard with pronunciation. Strict input/output schemas bound WAV bytes, duration,
candidate labels, finite internal ranking scores and segment results. Accent assets and
licenses are checked against a trusted bundled manifest. Separate cache versioning
avoids reusing an older app's incomplete model cache. Accent audio and results are
transient; they are not added to the pronunciation journal or progress averages.

Example speech uses a separate private worker process from pronunciation/accent
assessment, with lazy Kokoro/Kitten sessions and a shared English frontend. Both
processes use the same bundled executable with distinct roles and disjoint model
cache namespaces. Stopping long synthesis terminates only the voice worker, even
during initialization, and leaves a concurrent assessment running. A small verified
BART ONNX fallback avoids Torch at runtime. The main process validates bounded PCM WAV output, writes a private
temporary file, plays it with macOS `afplay`, and removes it on completion or
cancellation. Request identifiers and generation tokens prevent stopped or superseded
requests from starting playback later; output from a stopped child cannot resolve
a newer child's initialization. Voice choice is stored with other settings. No system
speech voice or runtime model download is used as a fallback.

Storage version 2 retains up to 1,000 journal entries, never audio. Version 1 journals migrate without loss, while old endpoint/key/consent fields are removed. Historical provider labels remain readable. Atomic writes, a single-instance lock and recovery copies protect records.

Busy capture/assessment/save states lock conflicting actions. Permission and silence errors offer file import. Unsaved sentence navigation asks the learner to save or clear audio. Low-confidence colors mean “compare this again,” not “you definitely pronounced it incorrectly.”
