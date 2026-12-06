import { z } from "zod";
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
    dailyGoal: z.number().int().min(1).max(10).optional(),
    showKorean: z.boolean().optional(),
    rate: z.number().min(0.5).max(1.2).optional(),
  })
  .strict();
