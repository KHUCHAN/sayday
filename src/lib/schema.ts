import { z } from "zod";
import { accentLabels } from "./accents";
import { l1Labels, l1Models, l1Specs } from "./l1-accents";
export const l1AccentResultSchema = z
  .object({
    provider: z.literal("local"),
    model: z.enum(l1Models),
    modelVersion: z.string().min(1).max(80),
    durationSeconds: z.number().finite().min(10).max(30),
    runtimeMs: z.number().finite().nonnegative(),
    candidates: z.array(z.object({ label: z.enum(l1Labels) })).length(3),
  })
  .refine(
    (r) =>
      new Set(r.candidates.map((c) => c.label)).size === 3 &&
      r.candidates.every((c) => l1Specs[r.model].labels.includes(c.label)),
  );
export const accentResultSchema = z
  .object({
    provider: z.literal("local"),
    modelVersion: z.string().min(1).max(80),
    durationSeconds: z.number().finite().min(10).max(30),
    runtimeMs: z.number().finite().nonnegative(),
    candidates: z
      .array(
        z.object({
          label: z.enum(accentLabels),
          score: z.number().finite().min(0).max(1),
        }),
      )
      .length(3)
      .refine(
        (c) =>
          new Set(c.map((v) => v.label)).size === 3 &&
          c[0].score >= c[1].score &&
          c[1].score >= c[2].score,
      ),
    segments: z
      .array(
        z.object({
          startSeconds: z.number().finite().nonnegative().max(15),
          durationSeconds: z.literal(15),
          label: z.enum(accentLabels),
        }),
      )
      .max(2),
    segmentCheck: z.enum(["not-run", "consistent", "varied", "insufficient"]),
  })
  .superRefine((r, ctx) => {
    const expectedStarts = [0, r.durationSeconds - 15];
    const bad =
      r.durationSeconds <= 15
        ? r.segmentCheck !== "not-run" || r.segments.length !== 0
        : r.segmentCheck === "not-run" ||
          (r.segmentCheck === "insufficient"
            ? r.segments.length !== 1
            : r.segments.length !== 2) ||
          r.segments.some(
            (s, i) =>
              s.startSeconds + s.durationSeconds > r.durationSeconds + 0.001 ||
              (r.segments.length === 2 &&
                Math.abs(s.startSeconds - expectedStarts[i]) > 0.001) ||
              (r.segments.length === 1 &&
                !expectedStarts.some(
                  (start) => Math.abs(start - s.startSeconds) < 0.001,
                )),
          ) ||
          (r.segments.length === 2 &&
            (r.segmentCheck === "consistent") !==
              r.segments.every((s) => s.label === r.candidates[0].label));
    if (bad)
      ctx.addIssue({
        code: "custom",
        message: "Accent segments must agree with input duration and result.",
      });
  });
const score = z.number().finite().min(0).max(100);
export const assessmentSchema = z.object({
  provider: z.enum(["local", "azure"]),
  transcript: z.string().max(5000),
  referenceText: z.string().max(500).optional(),
  modelVersion: z.string().max(50).optional(),
  runtimeMs: z.number().finite().nonnegative().optional(),
  warnings: z.array(z.string().max(500)).max(100).optional(),
  retryRecommended: z.boolean().optional(),
  accuracy: score,
  fluency: score,
  completeness: score.nullable(),
  pronunciation: score,
  words: z
    .array(
      z.object({
        word: z.string().max(200),
        accuracy: score.nullable(),
        error: z.string().max(100),
        offset: z.number().finite().nonnegative(),
        duration: z.number().finite().nonnegative(),
        phonemes: z
          .array(
            z.object({
              phoneme: z.string().max(30),
              accuracy: score.nullable(),
              heard: z.string().max(100).nullable().optional(),
            }),
          )
          .max(100),
      }),
    )
    .max(500),
});
export const sessionSchema = z
  .object({
    id: z.string().uuid(),
    lessonId: z.string().min(1).max(80),
    text: z.string().trim().min(1).max(500),
    createdAt: z.iso.datetime(),
    duration: z.number().min(0.5).max(30),
    mode: z.enum(["self", "local", "azure"]),
    assessment: assessmentSchema.optional(),
    reflection: z.string().max(2000),
  })
  .superRefine((s, ctx) => {
    if (
      (s.mode !== "self") !== Boolean(s.assessment) ||
      (s.assessment && s.mode !== s.assessment.provider)
    )
      ctx.addIssue({
        code: "custom",
        message: "Assessment and session mode must agree.",
      });
  });
export const settingsInputSchema = z
  .object({
    uiLanguage: z.enum(["ko", "en"]).optional(),
    dailyGoal: z.number().int().min(1).max(10).optional(),
    showKorean: z.boolean().optional(),
    rate: z.number().min(0.5).max(1.2).optional(),
    voice: z.enum(["heart", "serena"]).optional(),
  })
  .strict();
