import { _electron, expect } from "@playwright/test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
const executablePath = resolve(
  "release/mac-arm64/Sayday.app/Contents/MacOS/Sayday",
);
const directory = await mkdtemp(join(tmpdir(), "sayday-package-smoke-"));
const wav = join(directory, "sample.wav");
execFileSync("/usr/bin/say", [
  "-v",
  "Samantha",
  "-o",
  join(directory, "sample.aiff"),
  "Could I get a small coffee, please?",
]);
execFileSync("/usr/bin/afconvert", [
  "-f",
  "WAVE",
  "-d",
  "LEI16@16000",
  "-c",
  "1",
  join(directory, "sample.aiff"),
  wav,
]);
async function launch() {
  return _electron.launch({
    executablePath,
    args: [],
    env: { ...process.env, SAYDAY_DATA_DIR: directory, SAYDAY_DEV_URL: "" },
  });
}
let app = await launch();
try {
  let page = await app.firstWindow();
  expect(await app.evaluate(({ app }) => app.getVersion())).toBe("1.6.0");
  await expect(page.locator(".version")).toHaveText("v1.6");
  await app.evaluate(({ session }) => {
    globalThis.__httpRequests = [];
    session.defaultSession.webRequest.onBeforeRequest(
      { urls: ["http://*/*", "https://*/*"] },
      (details, callback) => {
        globalThis.__httpRequests.push(details.url);
        callback({ cancel: true });
      },
    );
  });
  await expect(
    page.getByRole("heading", { name: "Make yourself heard." }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".hero-art img")
        .evaluate((img) => img.complete && img.naturalWidth > 0),
    )
    .toBe(true);
  await page.getByRole("button", { name: "연습 방법 보기" }).click();
  const guide = page.getByRole("dialog", { name: "듣고, 말하고, 비교하기" });
  await expect(guide).toBeVisible();
  await expect
    .poll(() =>
      guide
        .locator("img")
        .evaluate((img) => img.complete && img.naturalWidth > 0),
    )
    .toBe(true);
  await page.screenshot({
    path: "output/playwright/38-packaged-guide.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await expect(guide).not.toBeVisible();
  const prefs = await app.evaluate(({ BrowserWindow }) => {
    const p =
      BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
    return {
      sandbox: p.sandbox,
      contextIsolation: p.contextIsolation,
      nodeIntegration: p.nodeIntegration,
    };
  });
  expect(prefs).toEqual({
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
  });
  await page.evaluate(() => {
    globalThis.__coldVoiceStopped = false;
    globalThis.__coldVoiceError = "";
    void window.sayday
      .speak("A little practice every day.", 1, "heart")
      .then(() => {
        globalThis.__coldVoiceStopped = true;
      })
      .catch((error) => {
        globalThis.__coldVoiceError = String(error);
        globalThis.__coldVoiceStopped = true;
      });
  });
  // Interrupt real cold worker initialization, including a possible partial cache copy.
  await page.waitForTimeout(50);
  await page.evaluate(() => window.sayday.stopSpeaking());
  await expect
    .poll(() => page.evaluate(() => globalThis.__coldVoiceStopped), {
      timeout: 3_000,
    })
    .toBe(true);
  expect(await page.evaluate(() => globalThis.__coldVoiceError)).toBe("");
  await page.getByRole("button", { name: "오늘의 연습 시작하기" }).click();
  await page.getByRole("button", { name: "예문 듣기", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "예문 듣기", exact: true }),
  ).toBeEnabled({ timeout: 20_000 });
  await page
    .getByLabel("음성 파일 가져오기", { exact: true })
    .setInputFiles(wav);
  await expect(page.getByLabel("내 녹음 재생")).toBeVisible();
  await page.getByLabel("내 녹음 재생").evaluate((a) => a.play());
  await expect
    .poll(() => page.getByLabel("내 녹음 재생").evaluate((a) => a.currentTime))
    .toBeGreaterThan(0);
  await page
    .getByRole("button", { name: "무료 발음 평가하기", exact: true })
    .click();
  await expect(
    page.getByText("무료 로컬 발음 평가", { exact: true }),
  ).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(".word-scores button")).toHaveCount(7);
  await page
    .locator(".word-scores button")
    .filter({ hasText: "coffee" })
    .click();
  await expect(page.locator(".phoneme-detail")).toContainText("소리별 수용도");
  await page.locator(".reflection-disclosure summary").click();
  await page.getByLabel("오늘의 작은 발견").fill("Packaged app smoke test.");
  await page.getByRole("button", { name: "연습 저장하기" }).click();
  await expect(
    page.getByRole("button", { name: "연습 저장 완료" }),
  ).toBeVisible();
  await page.screenshot({
    path: "output/playwright/09-packaged-app.png",
    fullPage: true,
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Accent explorer 악센트 탐색" })
    .click();
  const accentStarted = Date.now();
  for (const [name, label] of [
    ["english173", "북미 영어 계열"],
    ["english460", "잉글랜드 영어 계열"],
    ["korean61", "동아시아 계열"],
  ]) {
    await page
      .getByLabel("악센트 음성 파일 가져오기")
      .setInputFiles(resolve(`tmp/accent-tests/${name}.wav`));
    await page
      .getByRole("button", { name: "악센트 살펴보기", exact: true })
      .click();
    await expect(page.locator(".accent-candidates li.first h3")).toHaveText(
      label,
      { timeout: 60_000 },
    );
    await expect(page.locator(".accent-candidates li")).toHaveCount(3);
  }
  const accentMs = Date.now() - accentStarted;
  const l1Results = {};
  await page
    .getByLabel("악센트 음성 파일 가져오기")
    .setInputFiles(join(process.cwd(), "tmp/accent-tests/korean61.wav"));
  await page
    .getByRole("button", { name: "다른 모델과 비교", exact: true })
    .click();
  for (const [model, expected] of [
    ["wav2vec2", ["스페인어 영향", "한국어 영향", "아랍어 영향"]],
    ["distilhubert", ["베트남어 영향", "힌디어 영향", "한국어 영향"]],
  ]) {
    await page.getByLabel("비교할 모델").selectOption(model);
    await page
      .getByRole("button", { name: "모어 영향 분석하기", exact: true })
      .click();
    await expect(page.locator(".l1-candidates strong")).toHaveText(expected, {
      timeout: 60_000,
    });
    l1Results[model] = await page
      .locator(".l1-candidates strong")
      .allTextContents();
  }
  // Force a real L1 → Voxlect reload in the same assessment worker.
  const afterL1 = await page.evaluate(
    (audio) => window.sayday.detectAccent({ audio }),
    Array.from(await readFile(resolve("tmp/accent-tests/english173.wav"))),
  );
  expect(afterL1.modelVersion).toBe("voxlect-small-onnx-v1");
  expect(afterL1.candidates[0].label).toBe("north_america");
  await page.locator(".l1-explorer").scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "output/playwright/28-packaged-l1.png",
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
  await page.getByRole("button", { name: "악센트 탐색으로 돌아가기" }).click();
  await page
    .getByRole("button", { name: "악센트 살펴보기", exact: true })
    .click();
  await expect(page.locator(".accent-candidates li.first h3")).toHaveText(
    "동아시아 계열",
  );
  await page.locator("#main-content").evaluate((node) => node.scrollTo(0, 0));
  await page.screenshot({
    path: "output/playwright/23-packaged-accent.png",
    fullPage: true,
    animations: "disabled",
  });
  expect(await app.evaluate(() => globalThis.__httpRequests)).toEqual([]);
  await page.getByRole("button", { name: "Settings 연습 환경" }).click();
  await page.getByLabel("예문 목소리").selectOption("serena");
  const voicePreview = page.getByRole("button", {
    name: "설정한 속도로 들어보기",
  });
  await voicePreview.click();
  await expect(voicePreview).toBeDisabled();
  await expect(voicePreview).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "설정 저장하기" }).click();
  await expect(
    page.getByText("설정을 저장했어요. 다음 연습부터 적용돼요."),
  ).toBeVisible();
  await page.locator("#main-content").evaluate((node) => node.scrollTo(0, 0));
  await page.screenshot({
    path: "output/playwright/25-packaged-voices.png",
    fullPage: true,
    animations: "disabled",
  });
  await page
    .locator(".language-switch")
    .getByRole("button", { name: "English", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByLabel("Interface language", { exact: true }),
  ).toHaveValue("en");
  await page.screenshot({
    path: "output/playwright/44-packaged-english-settings.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.evaluate(() => localStorage.removeItem("sayday-ui-language"));
  await app.close();
  app = await launch();
  page = await app.firstWindow();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("button", { name: "My progress", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Could I get a small coffee/ }),
  ).toBeVisible();
  expect(
    JSON.parse(await readFile(join(directory, "practice.json"), "utf8"))
      .sessions,
  ).toHaveLength(1);
  expect(
    JSON.parse(await readFile(join(directory, "practice.json"), "utf8"))
      .settings.voice,
  ).toBe("serena");
  await writeFile(
    "output/playwright/packaged-smoke.json",
    JSON.stringify(
      {
        passed: true,
        platform: process.platform,
        architecture: process.arch,
        version: "1.6.0",
        uiLanguage: "en",
        languageRestartPersistence: true,
        actualL1Candidates: l1Results,
        defaultAccentModel: afterL1.modelVersion,
        l1ToVoxlectReloadVerified: true,
        accentFixturesElapsedMs: accentMs,
        httpRequests: 0,
        physicalMicrophoneTested: false,
        checks: [
          "packaged ASAR startup",
          "local illustration assets and native guide dialog",
          "sandbox and IPC bridge",
          "native example TTS",
          "bundled Kokoro Heart and Kitten Nano Serena",
          "cold voice initialization cancellation and cache recovery",
          "voice selection and restart persistence",
          "Korean/English top switch and persisted English interface",
          "real speech import",
          "audio playback",
          "real bundled offline inference",
          "word and phoneme feedback",
          "bundled Voxlect Small real US, UK and Korean-L1 recordings",
          "both bundled L1 classifiers on actual Korean-L1 recording",
          "accent result accessibility",
          "zero renderer/main HTTP requests",
          "session persistence",
          "full process restart",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "Packaged Sayday.app smoke passed: startup, isolated renderer, TTS, audio import/playback, save, restart persistence.",
  );
} finally {
  await app.close();
}
