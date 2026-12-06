# American accent check — protocol fixed before inference

Question: do the actual pronunciation scores distinguish US from UK English, or
do they mainly reflect pronunciation/fluency? Does a dedicated, free accent model
provide useful additional evidence on the same recordings?

Source: Speech Accent Archive, George Mason University, official speaker XLSX and
OSF lossless FLAC release. Every speaker reads the same "Please call Stella"
paragraph. Evaluation only, original CC BY-NC-SA 4.0; no corpus audio in the app or
public Git repository. Record source URLs, hashes, metadata and failed downloads.

Select 30 adult speakers per group, 18 male and 12 female, seed 20261205, age
18–60. US: English L1, country=usa, English residence=usa. UK: English L1,
country=uk, English residence=uk. Korean: Korean L1, country=south korea,
English onset age >=5. Exact metadata strings, not inferred nationality from
voice. These are speaker-background proxies, not expert-rated accent labels;
Korean L1 speakers can also have US-like accents. Native US includes regional
variants and is not a narrowly certified General American reference group.
Randomize within each group/sex pool of available files before any model output.
Save selection and exclusions; do not select high/low scoring speakers.

Primary accent experiment: frozen CommonAccent ECAPA (Jzuluaga public checkpoint),
CPU four threads, full recordings and fixed first-10-second windows. Also retain
its output on the common predicted two-sentence crops as a secondary view. It has 16
classes, including us, england, scotland and wales; it has NO Korean class and no
validated unknown-accent reject option. Preserve all class scores and top label.
Report US and UK top-label recognition, US-vs-UK AUROC from raw US score,
native argmax-US decisions, group confusion, confidence intervals and
Korean speakers' predicted labels (not called ground-truth Korean error rate).
No fitting or threshold tuning on this sample. Before inference, source inspection
showed that this checkpoint's SpeechBrain classifier returns cosine scores, despite
the wrapper docstring calling them log posteriors. Keep the actual cosine values;
do not invent a posterior >=0.5 rule or call a score an American percentage.

Pronunciation checks: existing Pronunciada 1.1.7 outputs, optional native-sounding
head, OpenPronounce English student and Phonoryx context. The optional native head
is auxiliary, not a change to the app. Verify English score equivalence with the
production nativeness-disabled setting before sharing the other outputs.
Pronunciada first aligns the full paragraph to identify the common first two
sentences (14 words, ending "store"). Use that same predicted crop for each
pronunciation engine so inputs stay below their practical sentence limits. Save
the actual crop boundaries and hashes; no human score or group label is used to
choose a boundary. Report alignment failures and warnings without silently
discarding them. This introduces a shared Pronunciada alignment dependency.
Full-paragraph Pronunciada and dedicated accent-model outputs are also retained.

Use sentence totals and word-score means as continuous signals only. For each,
report group means/medians and US-vs-UK / US-vs-Korean / UK-vs-Korean AUROC with
speaker bootstrap intervals. There are no human pronunciation-accuracy ratings
here: do not calculate word-error precision, recall or a teacher-score correlation.
Fewer speakers after failures, recording quality, age, device and regional accent
differences remain confounds. Never interpret high pronunciation scores as proof
of US accent or native status. No new product feature is implied by this check.
