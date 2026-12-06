import { test, expect, _electron } from "@playwright/test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";

test("real offline model: voice → words and phonemes → saved score → wrong-word detection", async () => {
  test.setTimeout(90_000);
  const directory = await mkdtemp(join(tmpdir(), "sayday-real-model-"));
  const wav = join(directory, "voice.wav");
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
    wav,
  ]);
  const app = await _electron.launch({
    args: [join(process.cwd(), "dist-electron/main.cjs")],
    env: { ...process.env, SAYDAY_DATA_DIR: directory, SAYDAY_DEV_URL: "" },
  });
  try {
    await app.evaluate(({ session }) => {
      (globalThis as any).__httpRequests = [];
      session.defaultSession.webRequest.onBeforeRequest(
        { urls: ["http://*/*", "https://*/*"] },
        (details, callback) => {
          (globalThis as any).__httpRequests.push(details.url);
          callback({ cancel: true });
        },
      );
    });
    const page = await app.firstWindow();
    await expect(
      page.getByRole("heading", { name: "Make yourself heard." }),
    ).toBeVisible();
    await page.getByRole("button", { name: "오늘의 연습 시작하기" }).click();
    await page
      .getByLabel("음성 파일 가져오기", { exact: true })
      .setInputFiles(wav);
    await expect(page.getByLabel("내 녹음 재생")).toBeVisible();
    const start = Date.now();
    await page
      .getByRole("button", { name: "무료 발음 평가하기", exact: true })
      .click();
    await expect(
      page.getByText("무료 로컬 발음 평가", { exact: true }),
    ).toBeVisible({ timeout: 60_000 });
    const firstMs = Date.now() - start;
    const words = page.locator(".word-scores button");
    await expect(words).toHaveCount(7);
    await words.filter({ hasText: "coffee" }).click();
    await expect(page.locator(".phoneme-detail")).toContainText(
      "소리별 수용도",
    );
    await page.getByRole("button", { name: "연습 저장하기" }).click();
    await expect(
      page.getByRole("button", { name: "연습 저장 완료" }),
    ).toBeVisible();
    const state = JSON.parse(
      await readFile(join(directory, "practice.json"), "utf8"),
    );
    expect(state.sessions[0].mode).toBe("local");
    expect(state.sessions[0].assessment.modelVersion).toBe("1.1.7");
    expect(state.sessions[0].assessment.words[5].accuracy).toBeGreaterThan(60);
    expect(state.encryptedKey).toBeUndefined();
    await page.screenshot({
      path: "output/playwright/10-real-local-feedback.png",
      fullPage: true,
      animations: "disabled",
    });
    const axe = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      axe.violations.map((v) => ({
        id: v.id,
        targets: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
    await page.getByRole("button", { name: "Practice 상황별 연습" }).click();
    await page.getByRole("button", { name: "내 문장 연습하기" }).click();
    await page
      .getByLabel("연습할 영어 문장")
      .fill("Could I get a small tea, please?");
    await page.getByRole("button", { name: "이 문장으로 시작" }).click();
    await page
      .getByLabel("음성 파일 가져오기", { exact: true })
      .setInputFiles(wav);
    await expect(page.getByLabel("내 녹음 재생")).toBeVisible();
    await page
      .getByRole("button", { name: "무료 발음 평가하기", exact: true })
      .click();
    await expect(
      page.getByText("무료 로컬 발음 평가", { exact: true }),
    ).toBeVisible();
    const tea = page.locator(".word-scores button").filter({ hasText: "tea" });
    await expect(tea).toHaveClass(/needs-work/);
    await tea.click();
    await expect(page.locator(".phoneme-detail")).toContainText("tea");
    await page.screenshot({
      path: "output/playwright/11-real-mismatched-word.png",
      fullPage: true,
      animations: "disabled",
    });
    expect(
      await app.evaluate(() => (globalThis as any).__httpRequests),
    ).toEqual([]);
    await writeFile(
      "output/playwright/real-model-integration.json",
      JSON.stringify(
        {
          passed: true,
          model: "Pronunciada 1.1.7 / ZIPA q4",
          usesFixtures: false,
          networkRequests: 0,
          firstEvaluationEndToEndMs: firstMs,
          firstAssessment: state.sessions[0].assessment,
          mismatchTeaButton: await tea.innerText(),
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
  }
});
