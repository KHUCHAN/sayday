# Korean / English interface — v1.6.0

The top bar has two explicit language buttons, **한국어** and **English**, with pressed-state semantics. Settings exposes the same preference. The app writes the selected language before switching the interface, reports a recoverable save error if needed and restores the preference from desktop storage on startup. Existing v1/v2 journals default to Korean; unsupported stored language codes also fall back without discarding valid sessions.

The interface translates menus, actions, lesson descriptions, articulation guidance, score explanations, accent/L1 names and limitations, dialogs, status/error messages and locale-sensitive dates. English practice references remain English. Korean sentence translations have a separate preference and a Korean language tag. User-entered notes, sentences and filenames are preserved.

The React locale provider updates text without changing the page/component key. The current recording URL, word/phone results, model comparison view and unsaved settings edits survive a switch. The switch is disabled during recording, decoding, assessment and session saving. The models and numerical benchmarks are unchanged.

## Observed validation

The complete local run passed **18/18 unit tests**, the TypeScript/production build and **17/17 actual Electron scenarios**. The final **packaged Mac app smoke also passed**, including English restoration after restart.

## Reproducible checks

- `pnpm test`: supported/invalid language input, interpolation/fallback, migration, durable English preference and preservation of journals when a stored locale is unsupported.
- `pnpm test:integration`: two new actual Electron flows cover top/Settings synchronization, retained edits, renderer-cache-independent restart, separate Korean translations, all six English pages, dialogs, malformed-file error translation and 390/900/1280-pixel layouts. Axe WCAG 2 A/AA and 2.1 AA checks run with no disabled rules. Accessibility checks wait for entrance animations to reach their final colors. The English empty-journal copy uses a darker color after the new audit exposed insufficient contrast.
- The second new flow imports actual synthesized speech for Pronunciada word/phone inference and an attributed human SAA recording for Voxlect. Korean/English switches retain the same recording URLs, exact scores and original notes. The comparison view also retains the same clip and primary result.
- `pnpm test:packaged`: actual ASAR app, both bundled voices, all bundled speech classifiers, journal save/restart and a Korean→English switch followed by full process restart with the renderer language cache cleared.

[Machine-readable language evidence](../output/playwright/language-v16.json) · [Packaged evidence](../output/playwright/packaged-smoke.json)

![English home and language switch](../output/playwright/40-english-home.png)
![English compact guide](../output/playwright/41-english-compact-guide.png)
![Actual pronunciation feedback in English](../output/playwright/42-english-real-feedback.png)
![Actual Voxlect result in English](../output/playwright/43-english-accent.png)
![Packaged English settings](../output/playwright/44-packaged-english-settings.png)

Physical microphone acoustics remain a manual check. The automated speech tests use actual model inference, file import and a synthetic microphone pipeline, not a claim that the user's microphone was tested.
