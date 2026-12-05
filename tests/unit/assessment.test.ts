import { describe, expect, it, vi } from "vitest";
import {
  assessAzure,
  parseAssessment,
  validateWav,
} from "../../electron/assessment";
import { encodeWav } from "../../src/lib/audio";
import {
  settingsInputSchema,
  sessionSchema,
  validEndpoint,
} from "../../src/lib/schema";
const response = {
  RecognitionStatus: "Success",
  NBest: [
    {
      Display: "Hello.",
      AccuracyScore: 84.3,
      FluencyScore: 77,
      CompletenessScore: 100,
      PronScore: 82,
      Words: [
        {
          Word: "hello",
          AccuracyScore: 83,
          ErrorType: "None",
          Offset: 2_000_000,
          Duration: 5_000_000,
          Phonemes: [{ Phoneme: "h", AccuracyScore: 79 }],
        },
      ],
    },
  ],
};
const wav = encodeWav(new Float32Array(16000).fill(0.1));
describe("pronunciation provider boundary", () => {
  it("sends canonical short WAV with exact reference and explicit phoneme assessment", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify(response), { status: 200 }),
      );
    const result = await assessAzure(
      "https://example.cognitiveservices.azure.com/",
      "fixture-not-a-real-key",
      wav,
      "Hello.",
      fetcher,
    );
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(
      "https://example.cognitiveservices.azure.com/stt/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed",
    );
    const header = JSON.parse(
      Buffer.from(
        init.headers["Pronunciation-Assessment"],
        "base64",
      ).toString(),
    );
    expect(header).toMatchObject({
      ReferenceText: "Hello.",
      GradingSystem: "HundredMark",
      Granularity: "Phoneme",
      EnableMiscue: true,
    });
    expect(init.redirect).toBe("error");
    expect(init.body).toEqual(Buffer.from(wav));
    expect(result.words[0]).toMatchObject({
      word: "hello",
      accuracy: 83,
      offset: 0.2,
      duration: 0.5,
    });
  });
  it.each([401, 403, 429, 500])(
    "turns HTTP %s into a recoverable error",
    async (status) => {
      await expect(
        assessAzure(
          "https://example.cognitiveservices.azure.com",
          "test",
          wav,
          "Hello.",
          vi.fn().mockResolvedValue(new Response("", { status })),
        ),
      ).rejects.toThrow(
        status === 429
          ? /사용량 한도/
          : [401, 403].includes(status)
            ? /키 또는 엔드포인트/
            : /응답하지 못했어요/,
      );
    },
  );
  it("handles network timeouts and malformed responses", async () => {
    await expect(
      assessAzure(
        "https://example.cognitiveservices.azure.com",
        "test",
        wav,
        "Hello.",
        vi.fn().mockRejectedValue(new Error("timeout")),
      ),
    ).rejects.toThrow(/연결하지 못했어요/);
    await expect(
      assessAzure(
        "https://example.cognitiveservices.azure.com",
        "test",
        wav,
        "Hello.",
        vi.fn().mockResolvedValue(new Response("bad json")),
      ),
    ).rejects.toThrow(/응답을 읽지 못했어요/);
  });
  it("does not manufacture zero scores when assessment fields are absent", () => {
    expect(() =>
      parseAssessment({
        RecognitionStatus: "Success",
        NBest: [{ Display: "Hello." }],
      }),
    ).toThrow(/유효한 점수/);
    expect(() => parseAssessment({ RecognitionStatus: "NoMatch" })).toThrow(
      /알아듣지 못했어요/,
    );
    expect(() =>
      parseAssessment({
        ...response,
        NBest: [{ ...response.NBest[0], AccuracyScore: 101 }],
      }),
    ).toThrow(/유효한 점수/);
  });
  it("accepts nested SDK assessments and missing word accuracy as unknown", () => {
    const result = parseAssessment({
      RecognitionStatus: "Success",
      NBest: [
        {
          Display: "Hello.",
          PronunciationAssessment: {
            AccuracyScore: 80,
            FluencyScore: 85,
            CompletenessScore: 100,
            PronScore: 81,
          },
          Words: [
            {
              Word: "hello",
              PronunciationAssessment: { ErrorType: "Omission" },
              Phonemes: [],
            },
          ],
        },
      ],
    });
    expect(result.words[0].accuracy).toBeNull();
    expect(result.words[0].error).toBe("Omission");
  });
});
describe("audio and security constraints", () => {
  it("encodes signed PCM correctly and enforces duration and sample format", () => {
    expect(validateWav(wav)).toBe(1);
    const view = new DataView(encodeWav(new Float32Array([-1, 0, 1])).buffer);
    expect(view.getInt16(44, true)).toBe(-32768);
    expect(view.getInt16(48, true)).toBe(32767);
    expect(() =>
      validateWav(encodeWav(new Float32Array(31 * 16000))),
    ).toThrow();
    expect(() =>
      validateWav(encodeWav(new Float32Array(16000), 44100)),
    ).toThrow();
    expect(() => validateWav(new Uint8Array(44))).toThrow();
  });
  it.each([
    "http://x.cognitiveservices.azure.com",
    "https://localhost",
    "https://a.cognitiveservices.azure.com.evil.com",
    "https://a.cognitiveservices.azure.com/@evil",
    "https://user:pass@a.cognitiveservices.azure.com",
    "https://a.cognitiveservices.azure.com:444",
  ])("rejects arbitrary endpoints: %s", (url) =>
    expect(validEndpoint(url)).toBe(false),
  );
  it("allows only valid resource origins and bounded settings", () => {
    expect(
      validEndpoint("https://sayday-test.cognitiveservices.azure.com"),
    ).toBe(true);
    expect(settingsInputSchema.safeParse({ dailyGoal: 500 }).success).toBe(
      false,
    );
    expect(settingsInputSchema.safeParse({ hasKey: true }).success).toBe(false);
    expect(settingsInputSchema.safeParse({ apiKey: "$(unsafe)" }).success).toBe(
      false,
    );
  });
  it("rejects sessions that claim a model score without a real assessment", () => {
    expect(
      sessionSchema.safeParse({
        id: crypto.randomUUID(),
        lessonId: "coffee",
        text: "Hello.",
        createdAt: new Date().toISOString(),
        duration: 1,
        mode: "azure",
        reflection: "",
      }).success,
    ).toBe(false);
  });
});
