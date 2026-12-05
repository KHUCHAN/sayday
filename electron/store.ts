import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { sessionSchema } from "../src/lib/schema";
import type { AppState, Settings } from "../src/lib/types";
export const defaultSettings: Settings = {
  dailyGoal: 3,
  showKorean: true,
  rate: 0.9,
  cloudConsent: false,
  endpoint: "",
  hasKey: false,
};
export class Store {
  private queue = Promise.resolve();
  state: AppState = { settings: { ...defaultSettings }, sessions: [] };
  encryptedKey = "";
  constructor(private directory: string) {}
  async load() {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    try {
      const data = JSON.parse(
        await readFile(join(this.directory, "practice.json"), "utf8"),
      );
      if (data.version !== 1 || !Array.isArray(data.sessions))
        throw new Error("Unknown data format");
      this.state.sessions = data.sessions
        .map((s: unknown) => sessionSchema.parse(s))
        .slice(-1000);
      const { settingsInputSchema } = await import("../src/lib/schema");
      const { hasKey: _hasKey, ...settings } = data.settings ?? {};
      const parsed = settingsInputSchema.omit({ apiKey: true }).parse(settings);
      this.state.settings = { ...defaultSettings, ...parsed, hasKey: false };
      this.encryptedKey =
        typeof data.encryptedKey === "string" ? data.encryptedKey : "";
      this.state.settings.hasKey = Boolean(this.encryptedKey);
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
        version: 1,
        settings: this.state.settings,
        encryptedKey: this.encryptedKey,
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
