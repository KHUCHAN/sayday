import { test, expect, _electron } from "@playwright/test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";

const fixture = (name: string) =>
  join(process.cwd(), "tmp/accent-tests", `${name}.wav`);
async function launch(extra: string[] = []) {
  const directory = await mkdtemp(join(tmpdir(), "sayday-accent-"));
  const app = await _electron.launch({
    args: [...extra, join(process.cwd(), "dist-electron/main.cjs")],
    env: { ...process.env, SAYDAY_DATA_DIR: directory, SAYDAY_DEV_URL: "" },
  });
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
  await page
    .getByRole("button", { name: "Accent explorer 악센트 탐색" })
    .click();
  return { app, page, directory };
}

test("real offline accent explorer: US, UK, short/noisy input, accessibility and recovery", async () => {
  test.setTimeout(120_000);
  const { app, page } = await launch();
  try {
    const input = page.getByLabel("악센트 음성 파일 가져오기");
    await expect(
      page.getByRole("heading", { name: "Where does your English lean?" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "악센트 살펴보기", exact: true }),
    ).toBeDisabled();
    await input.setInputFiles(fixture("english173"));
    await expect(page.getByLabel("악센트 녹음 재생")).toBeVisible();
    const firstStart = Date.now();
    await page
      .getByRole("button", { name: "악센트 살펴보기", exact: true })
      .click();
    await expect(page.locator(".accent-candidates li.first h3")).toHaveText(
      "북미 영어 계열",
      { timeout: 60_000 },
    );
    const firstMs = Date.now() - firstStart;
    await expect(page.locator(".accent-candidates li")).toHaveCount(3);
    await expect(page.locator(".accent-candidates")).not.toContainText("%");
    await page.locator("#main-content").evaluate((node) => node.scrollTo(0, 0));
    await page.screenshot({
      path: "output/playwright/20-accent-us.png",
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
    await input.setInputFiles(fixture("english460"));
    await page
      .getByRole("button", { name: "악센트 살펴보기", exact: true })
      .click();
    await expect(page.locator(".accent-candidates li.first h3")).toHaveText(
      "잉글랜드 영어 계열",
    );
    await page.locator("#main-content").evaluate((node) => node.scrollTo(0, 0));
    await page.screenshot({
      path: "output/playwright/21-accent-uk.png",
      fullPage: true,
      animations: "disabled",
    });
    await input.setInputFiles(fixture("short"));
    await expect(page.getByRole("alert")).toContainText("10~30초");
    await expect(page.locator(".accent-candidates li")).toHaveCount(0);
    await input.setInputFiles(fixture("noise"));
    await page
      .getByRole("button", { name: "악센트 살펴보기", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText("소음");
    await expect(page.locator(".accent-candidates li")).toHaveCount(0);
    await input.setInputFiles(fixture("english173"));
    await page
      .getByRole("button", { name: "악센트 살펴보기", exact: true })
      .click();
    await expect(page.locator(".accent-candidates li.first h3")).toHaveText(
      "북미 영어 계열",
    );
    await input.setInputFiles(fixture("partial-noise"));
    await page
      .getByRole("button", { name: "악센트 살펴보기", exact: true })
      .click();
    await expect(page.locator(".accent-candidates li")).toHaveCount(3);
    await expect(page.locator(".accent-consistency")).toContainText(
      "잘 들리는 구간의 후보만",
    );
    await input.setInputFiles(fixture("english173"));
    await page
      .getByRole("button", { name: "악센트 살펴보기", exact: true })
      .click();
    await expect(page.locator(".accent-candidates li.first h3")).toHaveText(
      "북미 영어 계열",
    );
    await page.setViewportSize({ width: 900, height: 760 });
    await page.locator("#main-content").evaluate((node) => node.scrollTo(0, 0));
    await page.screenshot({
      path: "output/playwright/22-accent-compact.png",
      fullPage: true,
      animations: "disabled",
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    expect(
      await app.evaluate(() => (globalThis as any).__httpRequests),
    ).toEqual([]);
    await writeFile(
      "output/playwright/accent-integration.json",
      JSON.stringify(
        {
          actualModel: true,
          firstClickToResultMs: firstMs,
          usTopLabel: "north_america",
          ukTopLabel: "english",
          shortInputRejected: true,
          noiseRejectedWithoutCandidates: true,
          recoveredAfterNoise: true,
          httpRequests: 0,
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

test("accent recording auto-stops within 30 seconds using an injected real speech stream", async () => {
  test.setTimeout(80_000);
  const { app, page } = await launch();
  try {
    // Chromium's fake microphone is silent on this Mac. Feed an attributed human
    // recording through Web Audio into the real MediaRecorder instead. This
    // verifies capture/encoding/auto-stop, without claiming physical mic coverage.
    await page.evaluate(
      async (bytes) => {
        const context = new AudioContext();
        const source = context.createBufferSource();
        source.buffer = await context.decodeAudioData(
          new Uint8Array(bytes).buffer,
        );
        source.loop = true;
        const destination = context.createMediaStreamDestination();
        source.connect(destination);
        const clock = { started: 0, stopped: 0 };
        (window as any).__captureAudioClock = clock;
        const track = destination.stream.getAudioTracks()[0];
        const stop = track.stop.bind(track);
        track.stop = () => {
          if (!clock.stopped) clock.stopped = context.currentTime;
          stop();
        };
        navigator.mediaDevices.getUserMedia = async () => {
          await context.resume();
          clock.started = context.currentTime;
          source.start();
          return destination.stream;
        };
      },
      Array.from(await readFile(fixture("english173"))),
    );
    const captureStarted = Date.now();
    await page
      .getByRole("button", { name: "영어 녹음하기", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "녹음 마치기", exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("악센트 녹음 재생")).toBeVisible({
      timeout: 40_000,
    });
    const duration = await page
      .getByLabel("악센트 녹음 재생")
      .evaluate((element: HTMLAudioElement) => element.duration);
    // A hosted Web Audio source can render fewer samples than wall-clock time
    // (observed: 18.24 s in a 29 s capture). Test the auto-stop against wall time
    // and the real input contract against decoded samples. Section comparison
    // is verified below with a deterministic 20 s human recording.
    const captureWallMs = Date.now() - captureStarted;
    const audioClockSeconds = await page.evaluate(() => {
      const clock = (window as any).__captureAudioClock;
      return clock.stopped - clock.started;
    });
    expect(captureWallMs).toBeGreaterThanOrEqual(28_000);
    expect(captureWallMs).toBeLessThan(38_000);
    expect(duration).toBeGreaterThanOrEqual(10);
    expect(duration).toBeLessThanOrEqual(30);
    await page
      .getByRole("button", { name: "악센트 살펴보기", exact: true })
      .click();
    await expect(page.locator(".accent-candidates li")).toHaveCount(3, {
      timeout: 60_000,
    });
    await expect(page.locator(".accent-consistency")).toBeVisible();
    await page
      .getByLabel("악센트 음성 파일 가져오기")
      .setInputFiles(fixture("english173-20s"));
    await page
      .getByRole("button", { name: "악센트 살펴보기", exact: true })
      .click();
    await expect(page.locator(".accent-candidates li")).toHaveCount(3);
    await expect(page.locator(".accent-consistency")).toContainText(
      /앞뒤 구간도|구간에 따라/,
    );
    const sectionResult = await page.evaluate(
      async (bytes) => window.sayday!.detectAccent({ audio: bytes }),
      Array.from(await readFile(fixture("english173-20s"))),
    );
    expect(sectionResult.durationSeconds).toBe(20);
    expect(sectionResult.segments).toHaveLength(2);
    expect(sectionResult.segments.map((s) => s.startSeconds)).toEqual([0, 5]);
    expect(["consistent", "varied"]).toContain(sectionResult.segmentCheck);
    await writeFile(
      "output/playwright/accent-recording.json",
      JSON.stringify(
        {
          actualModel: true,
          capturedSeconds: duration,
          captureWallMs,
          audioClockSeconds,
          deterministic20SecondSegments: sectionResult.segments,
          deterministic20SecondCheck: sectionResult.segmentCheck,
          captureSource:
            "Injected Web Audio stream from real public speech through actual MediaRecorder; physical microphone unverified",
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
  }
});

test("accent microphone permission denial recovers by importing real speech", async () => {
  const { app, page } = await launch();
  try {
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException("Permission denial fixture", "NotAllowedError");
      };
    });
    await page
      .getByRole("button", { name: "영어 녹음하기", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText("마이크 권한이 꺼져");
    await expect(
      page.getByRole("button", { name: "마이크 설정 열기", exact: true }),
    ).toBeVisible();
    await page
      .getByLabel("악센트 음성 파일 가져오기")
      .setInputFiles(fixture("english460"));
    await page
      .getByRole("button", { name: "악센트 살펴보기", exact: true })
      .click();
    await expect(page.locator(".accent-candidates li.first h3")).toHaveText(
      "잉글랜드 영어 계열",
      { timeout: 60_000 },
    );
  } finally {
    await app.close();
  }
});

test("accent IPC rejects malformed, short and silent audio, then recovers", async () => {
  test.setTimeout(90_000);
  const { app, page } = await launch();
  try {
    const short = Array.from(await readFile(fixture("short")));
    const silent = Array.from(await readFile(fixture("silence")));
    const valid = Array.from(await readFile(fixture("english173")));
    const outcomes = await page.evaluate(
      async ({ short, silent, valid }) => {
        const errors: string[] = [];
        for (const audio of [[0, 1, 2], short, silent]) {
          try {
            await window.sayday!.detectAccent({ audio });
            errors.push("unexpected success");
          } catch (e) {
            errors.push(String(e));
          }
        }
        const recovered = await window.sayday!.detectAccent({ audio: valid });
        return { errors, recovered };
      },
      { short, silent, valid },
    );
    expect(
      outcomes.errors.every((e) => !e.includes("unexpected success")),
    ).toBe(true);
    expect(outcomes.errors[1]).toContain("10~30초");
    expect(outcomes.recovered.candidates[0].label).toBe("north_america");
    expect(outcomes.recovered.modelVersion).toBe("voxlect-small-onnx-v1");
    expect(outcomes.recovered).not.toHaveProperty("nationality");
    expect(outcomes.recovered).not.toHaveProperty("americanPercentage");
  } finally {
    await app.close();
  }
});
