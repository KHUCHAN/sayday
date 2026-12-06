# Sayday v1.5 — quieter copy, useful artwork, clear secondary flows

Generated with the **built-in `image_gen` tool**, not the API-key CLI. Two selected
design boards and two selected illustration masters are committed. Actual text,
buttons, scores and forms remain accessible HTML; mockup numbers are illustrative,
never benchmark results or fabricated app activity.

## Saved artifacts

| Artifact | Final saved path | Role |
| --- | --- | --- |
| Main / studio / accent / help board | [ui-flow-v1.5.png](ui-flow-v1.5.png) | Design reference |
| Custom sentence / score guide / model comparison / delete board | [dialogs-and-comparison-v1.5.png](dialogs-and-comparison-v1.5.png) | Corrected design reference; no accent probabilities |
| Speaking companion master | [assets/practice-companion-v1.png](assets/practice-companion-v1.png) | Home and empty-journal illustration |
| Three-scene workflow master | [assets/practice-workflow-v1.png](assets/practice-workflow-v1.png) | Optional practice guide |
| Companion delivery image | [../public/assets/practice-companion-v1.png](../public/assets/practice-companion-v1.png) | 720×720 PNG, alpha preserved |
| Workflow delivery image | [../public/assets/practice-workflow-v1.png](../public/assets/practice-workflow-v1.png) | 1200×400 PNG, alpha preserved |

The two delivery images were only downscaled with macOS `sips`. No bitmap UI
controls are used. Lucide and the existing code-native brand mark remain vector
assets. Only selected finals are stored in the project.

## What changed and why

- Home now recommends an actual lesson and its first sentence, with one primary
  practice button and a quiet accent shortcut. Repeated confidence slogans,
  sidebar poem and footer copy are removed. Weekly activity still uses real data.
- A three-scene **practice guide dialog** replaces the large inline help paragraph.
  It opens on request and never blocks a first recording.
- A **score guide dialog** explains sentence /100 versus word/phone acceptance %.
  The visible result still says color is a replay cue, not a confirmed error.
  Word selection exposes real phone evidence and bounded playback of that word.
- **Custom sentence entry** is a focused dialog. Escape/cancel retains the draft
  while on the library screen; starting practice uses the typed sentence.
- **Accent result guidance** holds the supported families, broad-label caveats,
  segment explanation and noncommercial terms. The main view keeps a brief
  nationality limitation and shows ordinal results only.
- **L1 model comparison** is a secondary screen. Going there and back retains the
  exact recording URL and primary result. Actual model limitations stay visible;
  detailed benchmark counts and supported labels are expandable.
- **Delete confirmation** is a modal with initial focus on Cancel. It cannot be
  dismissed during the actual write; deletion errors appear inside the dialog.
- Optional reflection is collapsed until requested. Microphone errors remain
  inline with file import/settings recovery, so a recording is not interrupted
  by an unnecessary popup.

Native `dialog` provides an inert background, focus containment, Escape and focus
return. Long dialog content scrolls inside the viewport. Tests cover keyboard,
compact layouts, local image loading, accessible contrast and real inference.

## Final prompts

### Main design board — generate, `ui-mockup`

Reference: the v1.4 actual Accent explorer screenshot
`output/playwright/20-accent-us.png` at commit `fcbe168` (style reference only).

```text
Use case: ui-mockup. Asset type: high-fidelity design reference board for an existing Mac English pronunciation learning app, Sayday. Input image is a STYLE AND EXISTING UI REFERENCE ONLY; create a new design board, not an edit. Preserve its warm ivory, sunflower yellow, deep olive ink, mint, rounded friendly headings and quiet desktop sidebar. Primary request: simplify repetitive explanatory/marketing text and design a clear main page, practice results subpage, accent results page, and optional help popup. Four large detailed panels in a precise 2x2 design presentation, approx 2400x1800. Panel 1 home: Sayday sidebar, heading 'Make yourself heard.', one compact recommended coffee lesson with one primary button '연습 시작', cheerful small paper-craft microphone/coffee illustration, understated real weekly activity. Panel 2 pronunciation studio: readable English practice sentence, listen and record controls, compact real score summary, selectable word chips with clearly visible detail below, secondary '점수 안내'. Panel 3 accent explorer: a short 10–30s recording area beside three ranked accent family candidates, primary '악센트 살펴보기', short qualification '국적이 아닌 악센트 계열', secondary link '모델 비교' leading to a separate advanced subpage; keep detailed model warnings out of the primary task. Panel 4 optional help dialog over a dimmed studio: one concise heading '듣고, 말하고, 비교하기', 3 visual steps with short labels '듣기', '녹음', '비교', a close button and one '연습 시작' button. Labels remain legible but use very little text; no paragraphs, no fake percentage meters, no fabricated charts, no national flags, no full-screen onboarding gate, no dense card grids. This is a design artifact; real interactive controls will be implemented in code.
```

### Companion illustration — generate, `illustration-story`

Transparent background, no reference image.

```text
Use case: illustration-story. Asset type: polished transparent-background hero illustration for the existing Sayday Mac pronunciation-learning app, not a logo or icon. Primary request: a small, encouraging speaking-practice scene replacing decorative UI slogans. A friendly rounded sunflower-yellow speech-shaped character with two tiny dark olive eyes sits beside a small sculpted desktop microphone, one simple ivory coffee cup and two curved paper sound ribbons. Contemporary tactile paper-craft / matte clay illustration, softly rounded sculptural forms, subtle paper grain, natural soft shadows, restrained sophisticated editorial illustration. Palette only warm ivory, sunflower yellow, muted sage/mint and deep olive accents. A compact balanced composition occupying most of a near-square canvas, generous clean cutout margins, all parts fully visible. Bright, friendly adult learning app, not a child's toy advertisement. No text, letters, numbers, logos, flags, watermark, border, background rectangle, photoreal people or facial anatomy. Transparent background.
```

### Dialog / subpage board — generate, then correct

Style reference: the selected main design board above. Original generation:

```text
Use case: ui-mockup. Asset type: companion high-fidelity interaction design board for Sayday Mac app. Input image is an existing DESIGN STYLE REFERENCE ONLY. Create four distinct large readable panels in a precise 2x2 board, approximately 2400x1800, continuing the same warm ivory, sunflower yellow, deep olive ink, sage/mint and friendly rounded type. Minimal adult-friendly UI, generous whitespace, no decorative dashboard grids. Panel 1: custom sentence dialog over dimmed Practice library, title '내 문장 연습하기', one large English textarea containing 'Could I get a small coffee, please?', character counter, quiet Cancel and one green '이 문장으로 시작' button, close X. Panel 2: concise score explanation dialog over word-feedback studio, title '점수는 이렇게 읽어요', three editorial rows: sentence /100, word and sound acceptance %, and orange highlight means replay rather than certain error; no long paragraphs, close X, single '확인'. Panel 3: advanced model comparison subpage with back breadcrumb '악센트 탐색', title '모어 영향 비교', clearly marked '실험 기능', retained audio playback row from the previous screen, model selector Wav2Vec2 / DistilHuBERT, a compact warning that these models may misclassify, ranked three candidates, collapsible supported labels and benchmark details. No new recording request and no national flags. Panel 4: deletion confirmation dialog, clear heading '연습 기록을 삭제할까요?', small plain-language irreversible-action description, visible cancel button '취소', muted warm red destructive button '기록 모두 삭제하기', no celebration illustration. Show clear focus outlines on one control to communicate keyboard accessibility. Raster mockups are design references only; actual controls and text will be implemented as accessible HTML in the app.
```

The initial board invented accent percentages and used the wrong character limit.
It is not a selected project asset. Final built-in edit prompt:

```text
Edit this design board with only two factual corrections, preserving every other panel, layout, palette, illustration, type style and dialog design. In the LOWER LEFT model-comparison subpage, remove ALL percentage/confidence pills including 82%, 13%, 5%; do not replace them with any numeric score or probability. This feature only shows ordinal ranked labels. Replace the three candidate labels, top to bottom, with '스페인어 영향', '한국어 영향', '아랍어 영향'. Keep the small ordinal rank markers 1, 2, 3 on the left. Update its short warning to '참고용 실험 모델 · 국적 판정 아님'. In the UPPER LEFT custom-sentence dialog, change the character counter from 31/200 to '35/300' to match the shown 35-character sentence and the actual app limit. Everything else remains exactly as the original design reference. No extra art, no new paragraphs, no country flags.
```

### Workflow illustration — generate, `illustration-story`

Transparent background; companion illustration is a palette/material reference.

```text
Use case: illustration-story. Asset type: transparent wide three-scene editorial illustration for a short pronunciation-practice help dialog in Sayday. Input image is a PALETTE, TACTILE MATERIAL AND STYLE REFERENCE ONLY, not an edit target. Primary request: show listening, speaking and comparing in three equally spaced sculptural paper-craft scenes. Left: sage headphones gently surrounding a small yellow rounded speech form, two ivory sound ribbons. Center: a warm ivory desktop microphone with sage stand and small yellow sound ripples. Right: two overlapping curved ivory/mint paper strips with different dark olive sound waveforms and a small sunflower-yellow listening marker. Rich but restrained tactile paper grain, matte sculptural forms, subtle grounding shadows; refined friendly adult learning illustration. Wide horizontal composition about 3:1, each scene fully visible and separated by ample transparent space, similar scale and visual weight. No text, letters, numbers, arrows, UI buttons, border, background rectangle, watermark, national flags, realism of human anatomy. Transparent background. This is illustration artwork; real labels and steps will remain separate accessible HTML.
```
