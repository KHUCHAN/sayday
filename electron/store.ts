import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { sessionSchema } from "../src/lib/schema";
import type { AppState, Settings } from "../src/lib/types";
export const defaultSettings: Settings = {
  uiLanguage: "ko",
  dailyGoal: 3,
  showKorean: true,
  rate: 0.9,
  voice: "heart",
};
export class Store {
  private queue = Promise.resolve();
  state: AppState = { settings: { ...defaultSettings }, sessions: [] };
  constructor(private directory: string) {}
  async load() {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    try {
      const data = JSON.parse(
        await readFile(join(this.directory, "practice.json"), "utf8"),
      );
      if (![1, 2].includes(data.version) || !Array.isArray(data.sessions))
        throw new Error("Unknown data format");
      this.state.sessions = data.sessions
        .map((s: unknown) => sessionSchema.parse(s))
        .slice(-1000);
      const { settingsInputSchema } = await import("../src/lib/schema");
      const { dailyGoal, showKorean, rate, voice, uiLanguage } =
        data.settings ?? {};
      const parsed = settingsInputSchema.parse({
        dailyGoal,
        showKorean,
        rate,
        voice,
        uiLanguage: uiLanguage === "en" ? "en" : "ko",
      });
      this.state.settings = {
        ...defaultSettings,
        ...Object.fromEntries(
          Object.entries(parsed).filter(([, value]) => value !== undefined),
        ),
      };
      if (data.version === 1) await this.persist();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        // Preserve the original before allowing any subsequent writes.
        await rename(
          join(this.directory, "practice.json"),
          join(this.directory, `practice-recovery-${Date.now()}.json`),
        );
        this.state.storageWarning =
          "기존 기록을 읽지 못해 복구용 사본을 보관했어요. 새 연습을 시작할 수 있어요.";
      }
    }
    return this.state;
  }
  persist() {
    const snapshot = JSON.stringify(
      {
        version: 2,
        settings: this.state.settings,
        sessions: this.state.sessions,
      },
      null,
      2,
    );
    const operation = this.queue.then(async () => {
      const path = join(this.directory, "practice.json");
      await writeFile(`${path}.tmp`, snapshot, { mode: 0o600 });
      await rename(`${path}.tmp`, path);
    });
    this.queue = operation.catch(() => {});
    return operation;
  }
}
