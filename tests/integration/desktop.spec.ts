import {
  test,
  expect,
  _electron,
  type ElectronApplication,
  type Page,
} from "@playwright/test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { encodeWav } from "../../src/lib/audio";
let app: ElectronApplication;
let page: Page;
let directory: string;
let speechFile: string;
test.describe.configure({ mode: "serial" });
const errors: string[] = [];
async function launch() {
  app = await _electron.launch({
    args: [
      join(process.cwd(), "dist-electron/main.cjs"),
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      `--use-file-for-fake-audio-capture=${speechFile}`,
    ],
    env: { ...process.env, SAYDAY_DATA_DIR: directory, SAYDAY_DEV_URL: "" },
  });
  page = await app.firstWindow();
  page.on("pageerror", (e) => errors.push(e.message));
  await expect(
    page.getByRole("heading", { name: "Make yourself heard." }),
  ).toBeVisible();
}
test.beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "sayday-integration-"));
  speechFile = join(directory, "practice.wav");
  execFileSync("/usr/bin/say", [
    "-v",
    "Samantha",
    "-o",
    join(directory, "practice.aiff"),
    "Could I get a small coffee, please?",
  ]);
  execFileSync("/usr/bin/afconvert", [
    "-f",
    "WAVE",
    "-d",
    "LEI16@16000",
    "-c",
    "1",
    join(directory, "practice.aiff"),
    speechFile,
  ]);
  const original = await readFile(speechFile);
  const offset = original.indexOf(Buffer.from("data"));
  const size = original.readUInt32LE(offset + 4);
  const samples = new Float32Array(size / 2);
  for (let i = 0; i < samples.length; i++)
    samples[i] = original.readInt16LE(offset + 8 + i * 2) / 32768;
  await writeFile(speechFile, encodeWav(samples));
  await launch();
});
test.afterAll(async () => {
  await app?.close();
  expect(errors).toEqual([]);
});

test("home → native example voice → MediaRecorder capture → replay → save", async () => {
  await page.screenshot({
    path: "output/playwright/01-today.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "오늘의 연습 시작하기" }).click();
  await expect(
    page.getByRole("heading", { name: "Could I get a small coffee, please?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "예문 듣기", exact: true }).click();
  await expect(page.getByRole("button", { name: "듣는 중…" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "예문 듣기", exact: true }),
  ).toBeEnabled({ timeout: 20_000 });
  await page.screenshot({
    path: "output/playwright/02-studio.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "녹음 시작하기" }).click();
  await expect(page.getByRole("button", { name: "녹음 마치기" })).toBeVisible();
  await expect(page.locator(".language-switch button").first()).toBeDisabled();
  await expect(page.locator(".language-switch button").last()).toBeDisabled();
  await page.waitForTimeout(3500); // Real MediaRecorder capture needs time to accumulate speech.
  await page.getByRole("button", { name: "녹음 마치기" }).click();
  await expect
    .poll(
      async () =>
        (await page.getByLabel("내 녹음 재생").count()) +
        (await page.getByRole("alert").count()),
    )
    .toBeGreaterThan(0);
  // Chromium's synthetic device can produce silence on some macOS hosts. Exercise
  // the supported file-input recovery if the real capture is rejected as silent.
  const fallback = await page
    .getByRole("alert")
    .filter({ hasText: "녹음 소리가 너무 작아요" })
    .isVisible();
  if (fallback)
    await page.locator("input[type=file]").setInputFiles(speechFile);
  await writeFile(
    "output/playwright/capture-mode.txt",
    fallback
      ? "Chromium fake device was silent; recovered by importing macOS-generated speech. Physical microphone unverified.\n"
      : "Real MediaRecorder pipeline with a Chromium synthetic microphone reading macOS-generated speech. Physical microphone unverified.\n",
  );
  await expect(page.getByLabel("내 녹음 재생")).toBeVisible();
  await page
    .getByLabel("내 녹음 재생")
    .evaluate((audio: HTMLAudioElement) => audio.play());
  await expect
    .poll(() =>
      page
        .getByLabel("내 녹음 재생")
        .evaluate((a: HTMLAudioElement) => a.currentTime),
    )
    .toBeGreaterThan(0);
  await page.locator(".reflection-disclosure summary").click();
  await page
    .getByLabel("오늘의 작은 발견")
    .fill("please의 L을 가볍게 말해봤어요.");
  await page.getByRole("button", { name: "연습 저장하기" }).click();
  await expect(
    page.getByRole("button", { name: "연습 저장 완료" }),
  ).toBeVisible();
  await page.screenshot({
    path: "output/playwright/03-recorded-and-saved.png",
    fullPage: true,
  });
});

test("permission denial recovers through real audio import, playback and journal", async () => {
  await page.getByRole("button", { name: "좋아요, 다음 문장으로" }).click();
  await page.evaluate(() => {
    (window as any).__originalMedia = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied for recovery test", "NotAllowedError");
    };
  });
  await page.getByRole("button", { name: "녹음 시작하기" }).click();
  await expect(page.getByRole("alert")).toContainText("마이크 권한이 꺼져");
  await expect(page.locator(".import-button")).toBeEnabled();
  await page.screenshot({
    path: "output/playwright/04-permission-recovery.png",
    fullPage: true,
  });
  await page
    .getByLabel("음성 파일 가져오기", { exact: true })
    .setInputFiles(speechFile);
  await expect(page.getByLabel("내 녹음 재생")).toBeVisible();
  await page
    .getByLabel("내 녹음 재생")
    .evaluate((a: HTMLAudioElement) => a.play());
  await expect
    .poll(() =>
      page
        .getByLabel("내 녹음 재생")
        .evaluate((a: HTMLAudioElement) => a.currentTime),
    )
    .toBeGreaterThan(0);
  await page.locator(".reflection-disclosure summary").click();
  await page
    .getByLabel("오늘의 작은 발견")
    .fill("권한 없이 파일로 연습했어요.");
  await page.getByRole("button", { name: "연습 저장하기" }).click();
  await expect(
    page.getByRole("button", { name: "연습 저장 완료" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "My progress 나의 기록" }).click();
  await page
    .getByRole("button", { name: /I would like it with oat milk/ })
    .click();
  await expect(
    page.getByText("권한 없이 파일로 연습했어요.", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "output/playwright/05-progress.png",
    fullPage: true,
  });
});

test("saved state survives a complete app restart; settings persist without credentials", async () => {
  await app.close();
  await launch();
  await page.getByRole("button", { name: "My progress 나의 기록" }).click();
  await expect(
    page.getByRole("button", { name: /Could I get a small coffee/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /I would like it with oat milk/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings 연습 환경" }).click();
  await page.getByLabel("하루 연습 목표").selectOption("5");
  await page.getByRole("button", { name: "설정 저장하기" }).click();
  await expect(
    page.getByText("설정을 저장했어요. 다음 연습부터 적용돼요."),
  ).toBeVisible();
  const disk = JSON.parse(
    await readFile(join(directory, "practice.json"), "utf8"),
  );
  expect(disk.sessions).toHaveLength(2);
  expect(disk.settings.dailyGoal).toBe(5);
  await expect(
    page.getByText("무료 · 오프라인", { exact: true }),
  ).toBeVisible();
  expect(disk.encryptedKey).toBeUndefined();
  expect(JSON.stringify(disk)).not.toContain("audio/wav");
  await page.screenshot({
    path: "output/playwright/06-settings.png",
    fullPage: true,
  });
});

test("custom sentence + invalid audio + no fabricated scores + export", async () => {
  await page.getByRole("button", { name: "Practice 상황별 연습" }).click();
  await page.getByLabel("연습 검색").fill("no-such-topic");
  await expect(
    page.getByRole("heading", { name: "아직 그런 연습은 없어요." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "내 문장 연습하기" }).click();
  await page
    .getByLabel("연습할 영어 문장")
    .fill("I would love to share my project with you.");
  await page.getByRole("button", { name: "이 문장으로 시작" }).click();
  await expect(
    page.getByRole("heading", {
      name: "I would love to share my project with you.",
    }),
  ).toBeVisible();
  await page.getByLabel("음성 파일 가져오기", { exact: true }).setInputFiles({
    name: "broken.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from("not an audio file"),
  });
  await expect(page.getByRole("alert")).toContainText(
    "음성 파일을 읽지 못했어요",
  );
  await page
    .getByLabel("음성 파일 가져오기", { exact: true })
    .setInputFiles(speechFile);
  await expect(page.getByText("Self-review", { exact: true })).toBeVisible();
  await expect(page.getByText("정확도", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "연습 저장하기" }).click();
  await expect(
    page.getByRole("button", { name: "연습 저장 완료" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings 연습 환경" }).click();
  // Native export dialog is replaced at the OS boundary, all renderer and IPC work is real.
  const exportPath = join(directory, "export.json");
  await app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path });
  }, exportPath);
  await page.getByRole("button", { name: "기록 내보내기" }).click();
  await expect(page.getByText("연습 기록을 내보냈어요.")).toBeVisible();
  const exported = JSON.parse(await readFile(exportPath, "utf8"));
  expect(exported.sessions).toHaveLength(3);
  expect(exported.settings).toBeUndefined();
  expect(exported.encryptedKey).toBeUndefined();
});

test("sound coaching, responsive layout and accessibility on every page", async () => {
  const violations = [];
  for (const name of [
    "Today 오늘의 연습",
    "Practice 상황별 연습",
    "Sound lab 소리 연습실",
    "My progress 나의 기록",
    "Settings 연습 환경",
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator(".page-content")).toHaveCSS("opacity", "1");
    const report = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    violations.push(
      ...report.violations.map((v) => ({
        page: name,
        id: v.id,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          summary: n.failureSummary,
        })),
      })),
    );
  }
  await test.info().attach("accessibility", {
    body: JSON.stringify(violations, null, 2),
    contentType: "application/json",
  });
  await writeFile(
    "output/playwright/accessibility.json",
    JSON.stringify(violations, null, 2),
  );
  expect(violations).toEqual([]);
  await page.getByRole("button", { name: "Sound lab 소리 연습실" }).click();
  await page.getByRole("button", { name: /A thoughtful TH/ }).click();
  await expect(
    page.getByText("혀끝은 살짝 보이게, 바람은 계속."),
  ).toBeVisible();
  await page.screenshot({
    path: "output/playwright/07-sound-lab.png",
    fullPage: true,
  });
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `output/playwright/08-layout-${width}.png`,
      fullPage: true,
    });
  }
});

test("delete confirmation cancels safely then clears persisted records", async () => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: "Settings 연습 환경" }).click();
  await page
    .getByRole("button", { name: "모든 연습 기록 삭제", exact: true })
    .click();
  await page.getByRole("button", { name: "취소", exact: true }).click();
  expect(
    JSON.parse(await readFile(join(directory, "practice.json"), "utf8"))
      .sessions,
  ).toHaveLength(3);
  await page
    .getByRole("button", { name: "모든 연습 기록 삭제", exact: true })
    .click();
  await page
    .getByRole("button", { name: "기록 모두 삭제하기", exact: true })
    .click();
  await expect(
    page.getByText("모든 연습 기록을 삭제했어요.", { exact: true }),
  ).toBeVisible();
  expect(
    JSON.parse(await readFile(join(directory, "practice.json"), "utf8"))
      .sessions,
  ).toHaveLength(0);
});
