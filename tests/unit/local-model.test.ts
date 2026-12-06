import { describe, expect, it } from "vitest";
import { normalizeLocal, LocalModel } from "../../electron/local-model";
import { validateWav } from "../../electron/assessment";
import { encodeWav } from "../../src/lib/audio";
import { sessionSchema, settingsInputSchema } from "../../src/lib/schema";
const raw = {
  modelVersion: "1.1.7",
  referenceText: "Hello.",
  scores: { total: 0.82, accuracy: 0.85, fluency: 0.9 },
  completeness: 1,
  warnings: [],
  runtimeMs: 132,
  audio: { retry_recommended: false },
  words: [
    {
      text: "Hello",
      prob: 0.88,
      start: 0.1,
      end: 0.6,
      omitted: false,
      phones: [{ ipa: "h", prob: 0.7, heard: null }],
    },
  ],
};
describe("actual local model contract", () => {
  it("keeps reference text separate from any recognized transcript and preserves timings", () => {
    const r = normalizeLocal(raw);
    expect(r).toMatchObject({
      provider: "local",
      transcript: "",
      referenceText: "Hello.",
      pronunciation: 82,
      accuracy: 85,
      fluency: 90,
      completeness: 100,
      modelVersion: "1.1.7",
    });
    expect(r.words[0]).toMatchObject({
      word: "Hello",
      accuracy: 88,
      offset: 0.1,
      duration: 0.5,
    });
  });
  it("never invents missing scores or accepts invalid probabilities", () => {
    expect(() => normalizeLocal({ ...raw, scores: {} })).toThrow();
    expect(() =>
      normalizeLocal({ ...raw, words: [{ ...raw.words[0], prob: 2 }] }),
    ).toThrow();
  });
  it("retains omitted sounds, quality warnings and uncertain completeness", () => {
    const r = normalizeLocal({
      ...raw,
      completeness: null,
      audio: { retry_recommended: true },
      words: [
        {
          ...raw.words[0],
          prob: 0.1,
          omitted: true,
          phones: [{ ipa: "l", prob: 0.1, heard: "" }],
        },
      ],
    });
    expect(r.retryRecommended).toBe(true);
    expect(r.completeness).toBeNull();
    expect(r.words[0].error).toBe("Omission");
    expect(r.words[0].phonemes[0].heard).toBe("");
  });
  it("rejects absent runtime without any cloud fallback", async () => {
    await expect(
      new LocalModel(
        "/private/tmp/sayday-no-such-runtime",
        true,
        "/private/tmp/no-cache",
      ).assess(encodeWav(new Float32Array(16000)), "Hello."),
    ).rejects.toThrow(/포함되지 않은 빌드/);
  });
  it("rejects cloud credentials in the settings API", () => {
    expect(
      settingsInputSchema.safeParse({
        endpoint: "https://example.com",
        apiKey: "anything",
      }).success,
    ).toBe(false);
    expect(
      settingsInputSchema.safeParse({
        dailyGoal: 3,
        rate: 0.9,
        showKorean: true,
      }).success,
    ).toBe(true);
  });
  it("requires matching local provider and session mode", () => {
    expect(
      sessionSchema.safeParse({
        id: crypto.randomUUID(),
        lessonId: "coffee",
        text: "Hello.",
        createdAt: new Date().toISOString(),
        duration: 1,
        mode: "local",
        reflection: "",
        assessment: normalizeLocal(raw),
      }).success,
    ).toBe(true);
    expect(
      sessionSchema.safeParse({
        id: crypto.randomUUID(),
        lessonId: "coffee",
        text: "Hello.",
        createdAt: new Date().toISOString(),
        duration: 1,
        mode: "local",
        reflection: "",
      }).success,
    ).toBe(false);
  });
});
describe("audio boundary", () => {
  it("writes signed PCM with exact amplitude boundaries", () => {
    const view = new DataView(encodeWav(new Float32Array([-1, 0, 1])).buffer);
    expect(view.getInt16(44, true)).toBe(-32768);
    expect(view.getInt16(48, true)).toBe(32767);
  });
  it("accepts canonical 16 kHz mono WAV and enforces both duration limits", () => {
    expect(validateWav(encodeWav(new Float32Array(16000)))).toBe(1);
    expect(() =>
      validateWav(encodeWav(new Float32Array(31 * 16000))),
    ).toThrow();
    expect(() => validateWav(encodeWav(new Float32Array(100)))).toThrow();
    expect(() =>
      validateWav(encodeWav(new Float32Array(16000), 44100)),
    ).toThrow();
    expect(() => validateWav(new Uint8Array(44))).toThrow();
  });
});
