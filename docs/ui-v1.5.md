# UI / UX refresh — v1.5.0

The refresh removes repeated explanatory and marketing copy while preserving real
pronunciation/accent analysis. The [design artifact index and full prompts](../design/ui-v1.5.md)
contains two selected imagegen boards, two illustration masters and their local
delivery PNGs. [Asset hashes](../design/assets-v1.5.json) bind those exact files.

## Implemented flows

| Entry | Result | Preserved behavior |
| --- | --- | --- |
| Home primary button | Recommended real lesson | Same English reference, Korean coaching and actual weekly data |
| Home accent shortcut | Accent explorer | Offline Voxlect default, 10–30s recording/import and quality gate |
| Top help button | Illustrated practice guide dialog | Optional; does not start recording or reset the current lesson |
| Custom practice | Sentence-entry dialog | 300-character limit, typed draft survives Escape/cancel |
| Feedback → score guide | Sentence vs word/phone interpretation | Models/thresholds unchanged; visible replay-cue warning remains |
| Feedback → selected word | Phone evidence and bounded audio playback | Actual word offsets/durations; no synthetic model response |
| Accent → result guide | Supported families, meaning and limitations | Broad labels, no nationality/confidence claim; noncommercial notice |
| Accent → other models | Comparison subpage | Exact recording URL and primary result survive round trip |
| Settings → delete | Confirmation dialog | Initial Cancel focus; no dismissal while writing, errors stay in dialog |

Reflection notes are expandable. Microphone errors remain inline with a working
file-import route. Dialogs use native modal semantics, inert background, bounded
scrolling, Escape, focus containment and focus return. Underlying storage and
model IPC schemas are unchanged.

## Observed validation

- **15/15 unit tests** and TypeScript/production build passed.
- **15/15 actual Electron flows** passed in the final complete run. Existing
  recording, import recovery, voice cancellation, real word/phone inference,
  Voxlect, both L1 models, persistence and confirmed deletion remain covered.
- New flows test local PNG loading, help/custom/delete/score/accent dialogs,
  keyboard focus containment/return, Escape, retained custom draft, safe delete
  focus, compact dialogs and WCAG 2 A/AA + 2.1 AA checks with no reported violations.
- Actual model feedback verifies selected-word playback stops before the end of
  the full recording. A real SAA recording and its primary Voxlect result survive
  entering/leaving comparison without rerecording.
- The **packaged .app smoke passed**: local illustration loading inside ASAR,
  native guide, US/UK/Korean-L1 recordings, L1→Voxlect switching, word/phone
  feedback, both voices, cancellation, saving, restart and zero HTTP requests.

During iteration, the custom character counter had insufficient contrast; its
color was corrected. One initial full run exceeded an existing 20-second example
voice wait. The six serial desktop flows passed independently, then the final
full 15-flow run passed, without changing that timeout or model code. These are
functional observations, not a new audio-quality or performance benchmark.

Automation injects real speech into MediaRecorder or imports actual/public and
host-generated audio. **Physical microphone input is unverified.** No personal
user recordings are committed. The shipped engines, original accuracy limits,
license notices and previous numerical benchmark receipts are unchanged.

## Inspectable artifacts

- [Home](../output/playwright/30-home-v15.png)
- [Practice help](../output/playwright/31-practice-guide.png)
- [Custom sentence](../output/playwright/32-custom-dialog.png)
- [Deletion confirmation](../output/playwright/33-delete-dialog.png)
- [Compact help](../output/playwright/34-guide-compact.png)
- [Score interpretation](../output/playwright/35-score-guide.png)
- [Accent interpretation](../output/playwright/36-accent-guide.png)
- [Comparison subpage](../output/playwright/37-model-comparison.png)
- [Packaged guide](../output/playwright/38-packaged-guide.png)
- [Flow receipt](../output/playwright/ui-v15-flows.json)
- [Packaged receipt](../output/playwright/packaged-smoke.json)

The public installer is independently rebuilt and tested by the manually
dispatched macOS release workflow. Its archive checksum is published in its
release notes and SHA256SUMS file. Apple Silicon/macOS 14+, unsigned/unnotarized
community build. Voxlect remains noncommercial only.
