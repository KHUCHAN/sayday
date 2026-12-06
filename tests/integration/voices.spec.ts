import { test, expect, _electron } from "@playwright/test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("two actual offline voices: preview, saved selection, restart, cancellation and recovery", async () => {
  test.setTimeout(120_000);
  const directory = await mkdtemp(join(tmpdir(), "sayday-voices-"));
  const launch = () =>
    _electron.launch({
      args: [join(process.cwd(), "dist-electron/main.cjs")],
      env: { ...process.env, SAYDAY_DATA_DIR: directory, SAYDAY_DEV_URL: "" },
    });
  let app = await launch();
  try {
    let page = await app.firstWindow();
    await app.evaluate(({ session }) => {
      (globalThis as any).__http = [];
      session.defaultSession.webRequest.onBeforeRequest(
        { urls: ["http://*/*", "https://*/*"] },
        (details, callback) => {
          (globalThis as any).__http.push(details.url);
          callback({ cancel: true });
        },
      );
    });
    await page.getByRole("button", { name: "Settings 연습 환경" }).click();
    await expect(page.getByLabel("예문 목소리")).toHaveValue("heart");
    const preview = page.getByRole("button", {
      name: "설정한 속도로 들어보기",
    });
    for (const voice of ["heart", "serena"]) {
      await page.getByLabel("예문 목소리").selectOption(voice);
      await preview.click();
      await expect(preview).toBeDisabled();
      await expect(preview).toBeEnabled({ timeout: 30_000 });
      await expect(page.getByRole("alert")).toHaveCount(0);
    }
    await page.getByRole("button", { name: "설정 저장하기" }).click();
    await expect(
      page.getByText("설정을 저장했어요. 다음 연습부터 적용돼요."),
    ).toBeVisible();
    expect(
      JSON.parse(await readFile(join(directory, "practice.json"), "utf8"))
        .settings.voice,
    ).toBe("serena");
    await page.locator("#main-content").evaluate((node) => node.scrollTo(0, 0));
    await page.screenshot({
      path: "output/playwright/24-voice-selection.png",
      fullPage: true,
      animations: "disabled",
    });
    const rejected = await page.evaluate(async () => {
      try {
        await window.sayday!.speak("한국어", 1, "heart");
        return false;
      } catch {
        return true;
      }
    });
    expect(rejected).toBe(true);
    await page.evaluate(
      (audio) => {
        (window as any).__parallelAssessment = "pending";
        void window
          .sayday!.assess({ audio, text: "Please call Stella." })
          .then((result) => {
            (window as any).__parallelAssessment = result.provider;
          })
          .catch((error) => {
            (window as any).__parallelAssessment = String(error);
          });
      },
      Array.from(
        await readFile(join(process.cwd(), "tmp/accent-tests/english173.wav")),
      ),
    );
    await page.evaluate(() => {
      (window as any).__voiceDone = false;
      (window as any).__voiceError = "";
      const text =
        "A little practice every day helps me speak more clearly. ".repeat(8);
      void window
        .sayday!.speak(text, 0.5, "heart")
        .then(() => {
          (window as any).__voiceDone = true;
        })
        .catch((error) => {
          (window as any).__voiceError = String(error);
          (window as any).__voiceDone = true;
        });
    });
    const stoppedAt = Date.now();
    await page.evaluate(() => window.sayday!.stopSpeaking());
    await expect
      .poll(() => page.evaluate(() => (window as any).__voiceDone), {
        timeout: 3_000,
      })
      .toBe(true);
    expect(await page.evaluate(() => (window as any).__voiceError)).toBe("");
    const cancellationMs = Date.now() - stoppedAt;
    await expect
      .poll(() => page.evaluate(() => (window as any).__parallelAssessment), {
        timeout: 60_000,
      })
      .toBe("local");
    await page.evaluate(() =>
      window.sayday!.speak("Kevin and Paul are here.", 1, "serena"),
    );
    expect(await app.evaluate(() => (globalThis as any).__http)).toEqual([]);
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await page.getByRole("button", { name: "Settings 연습 환경" }).click();
    await expect(page.getByLabel("예문 목소리")).toHaveValue("serena");
    await writeFile(
      "output/playwright/voice-integration.json",
      JSON.stringify(
        {
          actualLocalModels: ["Kokoro Heart", "Kitten Nano Serena"],
          bothPreviewsPassed: true,
          selectionSurvivesRestart: true,
          invalidInputRejected: true,
          cancellationAndRecoveryPassed: true,
          cancellationMs,
          concurrentAssessmentSurvived: true,
          httpRequests: 0,
          physicalSpeakerAudibilityVerified: false,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
  }
});
