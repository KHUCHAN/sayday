import { test, expect, _electron, type Page } from "@playwright/test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";

async function launch() {
  const directory = await mkdtemp(join(tmpdir(), "sayday-ui-v15-"));
  const app = await _electron.launch({
    args: [join(process.cwd(), "dist-electron/main.cjs")],
    env: { ...process.env, SAYDAY_DATA_DIR: directory, SAYDAY_DEV_URL: "" },
  });
  const page = await app.firstWindow();
  await expect(
    page.getByRole("button", { name: "오늘의 연습 시작하기" }),
  ).toBeVisible();
  await expect(page.locator(".page-content")).toHaveCSS("opacity", "1");
  return { app, page, directory };
}
async function accessible(page: Page) {
  const result = await new AxeBuilder({ page })
    .setLegacyMode(true)
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    result.violations.map((v) => ({
      id: v.id,
      targets: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
}

test("image assets and dialogs: keyboard trap, Escape, focus return, draft preservation and safe delete focus", async () => {
  const { app, page } = await launch();
  try {
    await expect
      .poll(() =>
        page
          .locator(".hero-art img")
          .evaluate(
            (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
          ),
      )
      .toBe(true);
    await page.screenshot({
      path: "output/playwright/30-home-v15.png",
      fullPage: true,
      animations: "disabled",
    });
    const help = page.getByRole("button", { name: "연습 방법 보기" });
    await help.click();
    const dialog = page.getByRole("dialog", { name: "듣고, 말하고, 비교하기" });
    await expect(dialog).toBeVisible();
    await expect
      .poll(() =>
        dialog
          .locator("img")
          .evaluate(
            (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
          ),
      )
      .toBe(true);
    await expect(
      page.getByRole("button", { name: "도움말 닫기" }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: "연습 계속하기" }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: "도움말 닫기" }),
    ).toBeFocused();
    await accessible(page);
    await page.screenshot({
      path: "output/playwright/31-practice-guide.png",
      fullPage: true,
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(help).toBeFocused();
    await page
      .getByRole("button", { name: "Practice 상황별 연습", exact: true })
      .click();
    const custom = page.getByRole("button", { name: "내 문장 연습하기" });
    await custom.click();
    await expect(page.getByLabel("연습할 영어 문장")).toBeFocused();
    const sentence = "Could I get a small coffee, please?";
    await page.getByLabel("연습할 영어 문장").fill(sentence);
    await accessible(page);
    await page.screenshot({
      path: "output/playwright/32-custom-dialog.png",
      fullPage: true,
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await expect(custom).toBeFocused();
    await custom.click();
    await expect(page.getByLabel("연습할 영어 문장")).toHaveValue(sentence);
    await page.getByRole("button", { name: "취소", exact: true }).click();
    await page.getByRole("button", { name: "Settings 연습 환경" }).click();
    await page
      .getByRole("button", { name: "모든 연습 기록 삭제", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "취소", exact: true }),
    ).toBeFocused();
    await accessible(page);
    await page.screenshot({
      path: "output/playwright/33-delete-dialog.png",
      fullPage: true,
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "모든 연습 기록 삭제", exact: true }),
    ).toBeFocused();
    await page.setViewportSize({ width: 390, height: 844 });
    await help.click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const box = await dialog.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(390);
    expect(box!.height).toBeLessThanOrEqual(844);
    await accessible(page);
    await page.screenshot({
      path: "output/playwright/34-guide-compact.png",
      fullPage: true,
      animations: "disabled",
    });
  } finally {
    await app.close();
  }
});

test("real feedback: word replay and score guide; advanced comparison retains the same recording and result", async () => {
  test.setTimeout(90_000);
  const { app, page, directory } = await launch();
  try {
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
    await page.getByRole("button", { name: "오늘의 연습 시작하기" }).click();
    await page
      .getByLabel("음성 파일 가져오기", { exact: true })
      .setInputFiles(wav);
    await page
      .getByRole("button", { name: "무료 발음 평가하기", exact: true })
      .click();
    await expect(page.locator(".word-scores button")).toHaveCount(7, {
      timeout: 60_000,
    });
    await page
      .locator(".word-scores button")
      .filter({ hasText: "coffee" })
      .click();
    await page
      .getByRole("button", { name: "이 단어 듣기", exact: true })
      .click();
    const player = page.getByLabel("내 녹음 재생");
    await expect
      .poll(() =>
        player.evaluate((audio: HTMLAudioElement) => audio.currentTime),
      )
      .toBeGreaterThan(0);
    await expect
      .poll(() => player.evaluate((audio: HTMLAudioElement) => audio.paused))
      .toBe(true);
    expect(
      await player.evaluate(
        (audio: HTMLAudioElement) => audio.currentTime < audio.duration,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "점수 안내", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "점수는 이렇게 읽어요" }),
    ).toContainText("문장 점수와는 다른 지표");
    await accessible(page);
    await page.screenshot({
      path: "output/playwright/35-score-guide.png",
      fullPage: true,
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: "Accent explorer 악센트 탐색" })
      .click();
    await page
      .getByLabel("악센트 음성 파일 가져오기")
      .setInputFiles(join(process.cwd(), "tmp/accent-tests/english173.wav"));
    await page
      .getByRole("button", { name: "악센트 살펴보기", exact: true })
      .click();
    await expect(page.locator(".accent-candidates li.first h3")).toHaveText(
      "북미 영어 계열",
    );
    const url = await page.getByLabel("악센트 녹음 재생").getAttribute("src");
    await page.getByRole("button", { name: "결과 안내", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "악센트 결과 이해하기" }),
    ).toContainText("개별 국가를 구분할 수 없어요");
    await accessible(page);
    await page.screenshot({
      path: "output/playwright/36-accent-guide.png",
      fullPage: true,
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: "다른 모델과 비교", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "모어 영향 비교", exact: true }),
    ).toBeFocused();
    await expect(page.getByLabel("모델 비교 녹음 재생")).toHaveAttribute(
      "src",
      url!,
    );
    await expect(page.getByLabel("비교할 모델")).toBeVisible();
    await accessible(page);
    await page.screenshot({
      path: "output/playwright/37-model-comparison.png",
      fullPage: true,
      animations: "disabled",
    });
    await page
      .getByRole("button", { name: "악센트 탐색으로 돌아가기" })
      .click();
    await expect(page.getByLabel("악센트 녹음 재생")).toHaveAttribute(
      "src",
      url!,
    );
    await expect(page.locator(".accent-candidates li.first h3")).toHaveText(
      "북미 영어 계열",
    );
    await writeFile(
      "output/playwright/ui-v15-flows.json",
      JSON.stringify(
        {
          passed: true,
          actualPronunciationAndAccentModels: true,
          wordReplayStoppedBeforeEnd: true,
          keyboardAndFocusReturn: true,
          customDraftPreserved: true,
          comparisonRecordingAndResultPreserved: true,
          decorativeImagesLoadedLocally: true,
          physicalMicrophoneTested: false,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
  }
});
