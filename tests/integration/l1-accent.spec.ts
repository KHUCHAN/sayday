import { test, expect, _electron } from "@playwright/test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";

const fixture = (name: string) =>
  join(process.cwd(), "tmp/accent-tests", `${name}.wav`);
test("both real L1 models: Korean speech, switching, forced native classification, rejection, recovery, offline and accessibility", async () => {
  test.setTimeout(150_000);
  const directory = await mkdtemp(join(tmpdir(), "sayday-l1-"));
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
    await page
      .getByRole("button", { name: "Accent explorer 악센트 탐색" })
      .click();
    const button = page.getByRole("button", {
      name: "모어 영향 분석하기",
      exact: true,
    });
    const input = page.getByLabel("악센트 음성 파일 가져오기");
    const model = page.getByLabel("비교할 모델");
    async function importAudio(name: string) {
      const back = page.getByRole("button", {
        name: "악센트 탐색으로 돌아가기",
      });
      if (await back.isVisible()) await back.click();
      await input.setInputFiles(fixture(name));
      await page
        .getByRole("button", { name: "다른 모델과 비교", exact: true })
        .click();
    }
    await expect(
      page.getByRole("button", { name: "다른 모델과 비교", exact: true }),
    ).toBeDisabled();
    await importAudio("korean61");
    await button.click();
    await expect(page.locator(".l1-candidates li")).toHaveCount(3, {
      timeout: 60_000,
    });
    await expect(page.locator(".l1-candidates strong")).toHaveText([
      "스페인어 영향",
      "한국어 영향",
      "아랍어 영향",
    ]);
    await expect(page.locator(".l1-candidates")).not.toContainText("%");
    const first = await page.locator(".l1-candidates strong").allTextContents();
    await model.selectOption("distilhubert");
    await expect(page.locator(".l1-candidates li")).toHaveCount(0);
    await expect(page.locator("#l1-limit")).toContainText(
      "영어 원어민·알 수 없음 항목이 없어요",
    );
    await button.click();
    await expect(page.locator(".l1-candidates strong")).toHaveText(
      ["베트남어 영향", "힌디어 영향", "한국어 영향"],
      { timeout: 30_000 },
    );
    const second = await page
      .locator(".l1-candidates strong")
      .allTextContents();
    await page.locator(".l1-explorer").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: "output/playwright/26-l1-comparison.png",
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
    await importAudio("english173");
    await expect(page.locator(".l1-candidates li")).toHaveCount(0);
    await button.click();
    await expect(page.locator(".l1-candidates li")).toHaveCount(3);
    await expect(page.locator(".l1-candidates")).not.toContainText("영어 모어");
    await importAudio("noise");
    await button.click();
    await expect(page.getByRole("alert")).toContainText("소음");
    await expect(page.locator(".l1-candidates li")).toHaveCount(0);
    await importAudio("korean61");
    await button.click();
    await expect(page.locator(".l1-candidates li")).toHaveCount(3);
    const errors = await page.evaluate(
      async (audio) => {
        const results = [];
        for (const input of [
          { audio, model: "../../other" },
          { audio: [0, 1, 2], model: "wav2vec2" },
        ]) {
          try {
            await window.sayday!.detectL1Accent(input as any);
            results.push("unexpected success");
          } catch (e) {
            results.push(String(e));
          }
        }
        return results;
      },
      Array.from(await readFile(fixture("korean61"))),
    );
    expect(errors.every((e) => !e.includes("unexpected success"))).toBe(true);
    await page.setViewportSize({ width: 900, height: 760 });
    await page.locator(".l1-explorer").scrollIntoViewIfNeeded();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    await page.screenshot({
      path: "output/playwright/27-l1-compact.png",
      fullPage: true,
      animations: "disabled",
    });
    await page
      .getByRole("button", { name: "악센트 탐색으로 돌아가기" })
      .click();
    await page.getByRole("button", { name: "악센트 녹음 지우기" }).click();
    await expect(page.locator(".l1-candidates li")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "다른 모델과 비교", exact: true }),
    ).toBeDisabled();
    expect(
      await app.evaluate(() => (globalThis as any).__httpRequests),
    ).toEqual([]);
    await writeFile(
      "output/playwright/l1-integration.json",
      JSON.stringify(
        {
          actualModels: true,
          wav2vec2Candidates: first,
          distilhubertCandidates: second,
          knownKoreanSpeakerMisclassified: true,
          modelSwitchClearsResult: true,
          unsupportedNativeWarning: true,
          rejectedNoiseAndRecovered: true,
          invalidIpcRejected: true,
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
