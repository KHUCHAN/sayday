import { test, expect, _electron } from "@playwright/test";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";

test("cloud consent → real IPC → provider contract → error recovery → phonemes → saved scores", async () => {
  const directory = await mkdtemp(join(tmpdir(), "sayday-contract-"));
  const speechFile = join(directory, "voice.wav");
  execFileSync("/usr/bin/say", [
    "-v",
    "Samantha",
    "-o",
    join(directory, "voice.aiff"),
    "Could I get a small coffee, please?",
  ]);
  execFileSync("/usr/bin/afconvert", [
    "-f",
    "WAVE",
    "-d",
    "LEI16@16000",
    "-c",
    "1",
    join(directory, "voice.aiff"),
    speechFile,
  ]);
  const app = await _electron.launch({
    args: [join(process.cwd(), "dist-electron/main.cjs")],
    env: { ...process.env, SAYDAY_DATA_DIR: directory, SAYDAY_DEV_URL: "" },
  });
  try {
    const page = await app.firstWindow();
    await expect(
      page.getByRole("heading", { name: "Make yourself heard." }),
    ).toBeVisible();
    // Replace only OS cryptography and external HTTP. Never write a fake key to
    // the real Keychain or make a billable request. All app IPC, validation,
    // parsing, persistence, and UI interactions below execute normally.
    await app.evaluate(({ safeStorage }) => {
      safeStorage.isAsyncEncryptionAvailable = async () => true;
      safeStorage.encryptStringAsync = async (value) =>
        Buffer.from(`fixture:${value}`);
      safeStorage.decryptStringAsync = async (value) => ({
        result: value.toString().replace(/^fixture:/, ""),
        shouldReEncrypt: false,
      });
      (globalThis as any).__requests = [];
      globalThis.fetch = async (url, init) => {
        (globalThis as any).__requests.push({
          url,
          headers: init?.headers,
          length: (init?.body as Buffer)?.length,
        });
        if ((globalThis as any).__requests.length === 1)
          return new Response("", { status: 429 });
        return new Response(
          JSON.stringify({
            RecognitionStatus: "Success",
            NBest: [
              {
                Display: "Could I get a small coffee, please?",
                AccuracyScore: 81,
                FluencyScore: 86,
                CompletenessScore: 100,
                PronScore: 84,
                Words: [
                  {
                    Word: "small",
                    AccuracyScore: 65,
                    ErrorType: "Mispronunciation",
                    Offset: 10_000_000,
                    Duration: 5_000_000,
                    Phonemes: [
                      { Phoneme: "s", AccuracyScore: 90 },
                      { Phoneme: "l", AccuracyScore: 57 },
                    ],
                  },
                  {
                    Word: "please",
                    AccuracyScore: 94,
                    ErrorType: "None",
                    Offset: 15_000_000,
                    Duration: 4_000_000,
                    Phonemes: [{ Phoneme: "l", AccuracyScore: 94 }],
                  },
                ],
              },
            ],
          }),
          { status: 200 },
        );
      };
    });
    await page.getByRole("button", { name: "Settings 연습 환경" }).click();
    await page
      .getByLabel("Azure Speech 엔드포인트")
      .fill("https://fixture.cognitiveservices.azure.com");
    await page
      .getByLabel("Speech API 키", { exact: true })
      .fill("fixture-not-a-real-secret-123456");
    await page
      .getByRole("checkbox", { name: /모델 피드백을 요청할 때/ })
      .check();
    await page.getByRole("button", { name: "설정 저장하기" }).click();
    await expect(page.getByText("키 저장됨", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Today 오늘의 연습" }).click();
    await page.getByRole("button", { name: "오늘의 연습 시작하기" }).click();
    await page
      .getByLabel("음성 파일 가져오기", { exact: true })
      .setInputFiles(speechFile);
    await expect(page.getByLabel("내 녹음 재생")).toBeVisible();
    expect(
      await app.evaluate(() => (globalThis as any).__requests.length),
    ).toBe(0);
    await page.getByRole("button", { name: "모델 피드백 받기" }).click();
    await expect(page.getByRole("alert")).toContainText("사용량 한도");
    await expect(page.getByLabel("내 녹음 재생")).toBeVisible();
    await page.getByRole("button", { name: "모델 피드백 받기" }).click();
    await expect(
      page.getByText("Azure model feedback", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "small 65점", exact: true }).click();
    await expect(
      page.getByText("모델 음소 표기 · 소리별 정확도"),
    ).toBeVisible();
    await expect(
      page.locator(".phoneme-detail > div > span").filter({ hasText: "57점" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "연습 저장하기" }).click();
    await expect(
      page.getByRole("button", { name: "연습 저장 완료" }),
    ).toBeVisible();
    const stored = JSON.parse(
      await readFile(join(directory, "practice.json"), "utf8"),
    );
    expect(stored.sessions[0].mode).toBe("azure");
    expect(stored.sessions[0].assessment.pronunciation).toBe(84);
    const requests = await app.evaluate(() => (globalThis as any).__requests);
    expect(requests).toHaveLength(2);
    expect(requests[1].length).toBeGreaterThan(16000);
    const config = JSON.parse(
      Buffer.from(
        requests[1].headers["Pronunciation-Assessment"],
        "base64",
      ).toString(),
    );
    expect(config.ReferenceText).toBe("Could I get a small coffee, please?");
    await expect(page.locator(".page-content")).toHaveCSS("opacity", "1");
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      accessibility.violations.map((v) => ({
        id: v.id,
        targets: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
  } finally {
    await app.close();
  }
});
