import { describe, it, expect } from "vitest";
import { accentResultSchema } from "../../src/lib/schema";

const base = {
  provider: "local",
  modelVersion: "voxlect-small-onnx-v1",
  durationSeconds: 10,
  runtimeMs: 200,
  candidates: [
    { label: "north_america", score: 0.8 },
    { label: "east_asia", score: 0.1 },
    { label: "english", score: 0.05 },
  ],
  segments: [] as {
    startSeconds: number;
    durationSeconds: number;
    label: string;
  }[],
  segmentCheck: "not-run",
};
describe("accent IPC evidence", () => {
  it("accepts one-window and fully covered two-window results", () => {
    for (const durationSeconds of [10, 15, 20, 30]) {
      const long = durationSeconds > 15;
      expect(
        accentResultSchema.safeParse({
          ...base,
          durationSeconds,
          segments: long
            ? [0, durationSeconds - 15].map((startSeconds) => ({
                startSeconds,
                durationSeconds: 15,
                label: "north_america",
              }))
            : [],
          segmentCheck: long ? "consistent" : "not-run",
        }).success,
      ).toBe(true);
    }
    expect(
      accentResultSchema.safeParse({
        ...base,
        durationSeconds: 30,
        segmentCheck: "insufficient",
        segments: [
          { startSeconds: 15, durationSeconds: 15, label: "north_america" },
        ],
      }).success,
    ).toBe(true);
  });
  it("rejects legacy labels, invalid scores and misleading segment evidence", () => {
    const cases = [
      {
        ...base,
        candidates: [{ label: "us", score: 0.8 }, ...base.candidates.slice(1)],
      },
      {
        ...base,
        candidates: [
          base.candidates[0],
          base.candidates[0],
          base.candidates[2],
        ],
      },
      {
        ...base,
        candidates: [
          { label: "north_america", score: NaN },
          ...base.candidates.slice(1),
        ],
      },
      { ...base, candidates: [...base.candidates].reverse() },
      { ...base, durationSeconds: 30 },
      { ...base, segmentCheck: "consistent" },
      {
        ...base,
        durationSeconds: 20,
        segmentCheck: "consistent",
        segments: [0, 15].map((startSeconds) => ({
          startSeconds,
          durationSeconds: 15,
          label: "north_america",
        })),
      },
      {
        ...base,
        durationSeconds: 30,
        segmentCheck: "consistent",
        segments: [
          { startSeconds: 0, durationSeconds: 15, label: "north_america" },
          { startSeconds: 15, durationSeconds: 15, label: "english" },
        ],
      },
    ];
    for (const result of cases)
      expect(accentResultSchema.safeParse(result).success).toBe(false);
  });
});
