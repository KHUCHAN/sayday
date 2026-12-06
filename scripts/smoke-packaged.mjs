import { _electron, expect } from "@playwright/test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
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
  await expect(
    page.getByRole("heading", { name: "Make yourself heard." }),
  ).toBeVisible();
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
  await app.close();
  app = await launch();
  page = await app.firstWindow();
  await page.getByRole("button", { name: "My progress 나의 기록" }).click();
  await expect(
    page.getByRole("button", { name: /Could I get a small coffee/ }),
  ).toBeVisible();
  expect(
    JSON.parse(await readFile(join(directory, "practice.json"), "utf8"))
      .sessions,
  ).toHaveLength(1);
  await writeFile(
    "output/playwright/packaged-smoke.json",
    JSON.stringify(
      {
        passed: true,
        platform: process.platform,
        architecture: process.arch,
        checks: [
          "packaged ASAR startup",
          "sandbox and IPC bridge",
          "native example TTS",
          "real speech import",
          "audio playback",
          "real bundled offline inference",
          "word and phoneme feedback",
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
