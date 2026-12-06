import { test, expect, _electron, type Page } from "@playwright/test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";

async function launch(directory: string) {
  const app = await _electron.launch({
    args: [join(process.cwd(), "dist-electron/main.cjs")],
    env: { ...process.env, SAYDAY_DATA_DIR: directory, SAYDAY_DEV_URL: "" },
  });
  const page = await app.firstWindow();
  await expect(
    page.getByRole("heading", { name: "Make yourself heard." }),
  ).toBeVisible();
  return { app, page };
}
async function switchTo(page: Page, language: "en" | "ko") {
  await page
    .locator(".language-switch")
    .getByRole("button", {
      name: language === "en" ? "English" : "한국어",
      exact: true,
    })
    .click();
  await expect(page.locator("html")).toHaveAttribute("lang", language);
}
async function audit(page: Page) {
  await expect(page.locator(".page-content")).toHaveCSS("opacity", "1");
  // Measure the toast at its final colors, after its entrance fade completes.
  await page
    .locator(".toast")
    .evaluateAll((elements) =>
      Promise.all(
        elements.flatMap((element) =>
          element
            .getAnimations()
            .map((animation) => animation.finished.catch(() => {})),
        ),
      ),
    );
  const report = await new AxeBuilder({ page })
    .setLegacyMode(true)
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    report.violations.map((v) => ({
      id: v.id,
      targets: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
  const untranslated = await page.evaluate(() => {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    const values: string[] = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const element = node.parentElement;
      if (
        element?.checkVisibility() &&
        !element.closest('[lang="ko"]') &&
        /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(node.textContent || "")
      )
        values.push(node.textContent!.trim());
    }
    return values;
  });
  expect(untranslated).toEqual([]);
}

test("top language switch and Settings stay in sync, retain drafts, localize all pages, and persist through a full restart", async () => {
  test.setTimeout(90_000);
  const directory = await mkdtemp(join(tmpdir(), "sayday-language-"));
  let { app, page } = await launch(directory);
  try {
    await switchTo(page, "en");
    await expect(
      page.getByRole("button", { name: "Start today's practice", exact: true }),
    ).toBeVisible();
    await audit(page);
    await page.screenshot({
      path: "output/playwright/40-english-home.png",
      fullPage: true,
      animations: "disabled",
    });
    await page
      .getByRole("button", { name: "Practice guide", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Listen, speak, compare" }),
    ).toBeVisible();
    await audit(page);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByLabel("Daily practice goal").selectOption("5");
    await switchTo(page, "ko");
    await expect(page.getByLabel("하루 연습 목표")).toHaveValue("5");
    await expect(page.getByLabel("화면 언어", { exact: true })).toHaveValue(
      "ko",
    );
    await page.getByLabel("화면 언어", { exact: true }).selectOption("en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page
      .getByLabel("Show Korean translations", { exact: true })
      .uncheck();
    await page
      .getByRole("button", { name: "Save settings", exact: true })
      .click();
    await expect(
      page.getByText("Settings saved. They'll apply to your next practice."),
    ).toBeVisible();
    await audit(page);
    await page
      .getByRole("button", { name: "Delete all practice history", exact: true })
      .click();
    await audit(page);
    await expect(
      page.getByRole("button", { name: "Cancel", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    for (const name of [
      "Today",
      "Practice",
      "Sound lab",
      "Accent explorer",
      "My progress",
      "Settings",
    ]) {
      await page.getByRole("button", { name, exact: true }).click();
      await audit(page);
      for (const width of [390, 900, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        const languageButton = await page
          .locator(".language-switch button")
          .last()
          .boundingBox();
        expect(languageButton!.x + languageButton!.width).toBeLessThanOrEqual(
          width,
        );
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByRole("button", { name: "Practice guide", exact: true })
      .click();
    await audit(page);
    await page.screenshot({
      path: "output/playwright/41-english-compact-guide.png",
      fullPage: true,
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1280, height: 900 });
    // Clear the renderer startup hint: the desktop store must restore English on its own.
    await page.evaluate(() => localStorage.removeItem("sayday-ui-language"));
    await app.close();
    ({ app, page } = await launch(directory));
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(page.getByLabel("Daily practice goal")).toHaveValue("5");
    await expect(page.getByLabel("Show Korean translations")).not.toBeChecked();
    const disk = JSON.parse(
      await readFile(join(directory, "practice.json"), "utf8"),
    );
    expect(disk.settings).toMatchObject({
      uiLanguage: "en",
      dailyGoal: 5,
      showKorean: false,
      voice: "heart",
    });
    await page.getByRole("button", { name: "Practice", exact: true }).click();
    await page
      .getByRole("button", { name: "Practice my own sentence", exact: true })
      .click();
    await page
      .getByLabel("English sentence to practice")
      .fill("Could I get a small coffee, please?");
    await page
      .getByRole("button", { name: "Start with this sentence", exact: true })
      .click();
    await expect(page.locator(".translation")).toHaveCount(0);
    await page.getByLabel("Import audio file", { exact: true }).setInputFiles({
      name: "broken.wav",
      mimeType: "audio/wav",
      buffer: Buffer.from("not audio"),
    });
    await expect(page.getByRole("alert")).toContainText(
      "Couldn't read the audio",
    );
    await switchTo(page, "ko");
    await expect(page.getByRole("alert")).toContainText(
      "음성 파일을 읽지 못했어요",
    );
    await switchTo(page, "en");
    await audit(page);
  } finally {
    await app.close();
  }
});

test("live English/Korean switching preserves real pronunciation scores, recording, notes and Voxlect/comparison results", async () => {
  test.setTimeout(120_000);
  const directory = await mkdtemp(join(tmpdir(), "sayday-language-model-"));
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
  const { app, page } = await launch(directory);
  try {
    await page
      .getByRole("button", { name: "오늘의 연습 시작하기", exact: true })
      .click();
    await page
      .getByLabel("음성 파일 가져오기", { exact: true })
      .setInputFiles(wav);
    const url = await page.getByLabel("내 녹음 재생").getAttribute("src");
    await switchTo(page, "en");
    await expect(page.getByLabel("Play my recording")).toHaveAttribute(
      "src",
      url!,
    );
    await expect(page.locator(".translation")).toHaveAttribute("lang", "ko");
    await page
      .getByRole("button", {
        name: "Free pronunciation assessment",
        exact: true,
      })
      .click();
    await expect(page.locator(".word-scores button")).toHaveCount(7, {
      timeout: 60_000,
    });
    const scores = await page
      .locator(".assessment-scores strong")
      .allTextContents();
    await page.locator(".reflection-disclosure summary").click();
    await page.locator("#reflection").fill("내 메모는 그대로 / My own note");
    await switchTo(page, "ko");
    await expect(page.getByLabel("내 녹음 재생")).toHaveAttribute("src", url!);
    expect(
      await page.locator(".assessment-scores strong").allTextContents(),
    ).toEqual(scores);
    await expect(page.locator("#reflection")).toHaveValue(
      "내 메모는 그대로 / My own note",
    );
    await switchTo(page, "en");
    await page
      .getByRole("button", { name: "Score guide", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "How to read your scores" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: "Save practice", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Practice saved", exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: "output/playwright/42-english-real-feedback.png",
      fullPage: true,
      animations: "disabled",
    });
    await page
      .getByRole("button", { name: "Accent explorer", exact: true })
      .click();
    await page
      .getByLabel("Import accent audio file")
      .setInputFiles(join(process.cwd(), "tmp/accent-tests/english173.wav"));
    await page
      .getByRole("button", { name: "Explore my accent", exact: true })
      .click();
    await expect(page.locator(".accent-candidates li.first h3")).toHaveText(
      "North American English family",
    );
    const accentUrl = await page
      .getByLabel("Play accent recording")
      .getAttribute("src");
    await audit(page);
    await page
      .getByRole("button", { name: "Compare other models", exact: true })
      .click();
    await switchTo(page, "ko");
    await expect(page.getByLabel("모델 비교 녹음 재생")).toHaveAttribute(
      "src",
      accentUrl!,
    );
    await switchTo(page, "en");
    await audit(page);
    await page
      .getByRole("button", { name: "Back to Accent explorer", exact: true })
      .click();
    await expect(page.locator(".accent-candidates li.first h3")).toHaveText(
      "North American English family",
    );
    await expect(page.getByLabel("Play accent recording")).toHaveAttribute(
      "src",
      accentUrl!,
    );
    await page.screenshot({
      path: "output/playwright/43-english-accent.png",
      fullPage: true,
      animations: "disabled",
    });
    const disk = JSON.parse(
      await readFile(join(directory, "practice.json"), "utf8"),
    );
    expect(disk.sessions[0].reflection).toBe("내 메모는 그대로 / My own note");
    expect(disk.sessions[0].assessment.words).toHaveLength(7);
    await writeFile(
      "output/playwright/language-v16.json",
      JSON.stringify(
        {
          passed: true,
          actualPronunciationAndVoxlectModels: true,
          sameRecordingAndScoresPreserved: true,
          notesPreserved: true,
          settingsAndRestartPersistence: true,
          koreanTranslationsIndependent: true,
          englishPageAccessibility: true,
          testedWidths: [390, 900, 1280],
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
