import { z } from "zod";
const score = z.number().finite().min(0).max(100);
export const assessmentSchema = z.object({
  provider: z.literal("azure"),
  transcript: z.string().max(5000),
  accuracy: score,
  fluency: score,
  completeness: score,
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
    mode: z.enum(["self", "azure"]),
    assessment: assessmentSchema.optional(),
    reflection: z.string().max(2000),
  })
  .superRefine((s, ctx) => {
    if ((s.mode === "azure") !== Boolean(s.assessment))
      ctx.addIssue({
        code: "custom",
        message: "Assessment and session mode must agree.",
      });
  });
export function validEndpoint(value: string) {
  return /^https:\/\/[a-z0-9][a-z0-9-]{0,62}\.cognitiveservices\.azure\.com\/?$/.test(
    value,
  );
}
export const settingsInputSchema = z
  .object({
    dailyGoal: z.number().int().min(1).max(10).optional(),
    showKorean: z.boolean().optional(),
    rate: z.number().min(0.5).max(1.2).optional(),
    cloudConsent: z.boolean().optional(),
    endpoint: z
      .string()
      .trim()
      .max(160)
      .refine(
        (v) => v === "" || validEndpoint(v),
        "Azure Speech 리소스의 HTTPS 엔드포인트를 입력해 주세요.",
      )
      .optional(),
    apiKey: z
      .string()
      .trim()
      .max(256)
      .refine(
        (v) => v === "" || /^[a-zA-Z0-9_-]{16,256}$/.test(v),
        "Speech 키 형식을 확인해 주세요.",
      )
      .optional(),
  })
  .strict();
