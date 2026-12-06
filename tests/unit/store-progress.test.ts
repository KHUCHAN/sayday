import { describe, it, expect } from "vitest";
import { mkdtemp, writeFile, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../../electron/store";
import { practiceStats, dayKey } from "../../src/lib/progress";
import type { PracticeSession } from "../../src/lib/types";
const session = (date: string): PracticeSession => ({
  id: crypto.randomUUID(),
  lessonId: "coffee",
  text: "Hello.",
  createdAt: date,
  duration: 2,
  mode: "self",
  reflection: "조금씩.",
});
describe("local persistence", () => {
  it("upgrades v1 without retaining cloud credentials or losing the journal", async () => {
    const directory = await mkdtemp(join(tmpdir(), "sayday-upgrade-"));
    await writeFile(
      join(directory, "practice.json"),
      JSON.stringify({
        version: 1,
        settings: {
          cloudConsent: true,
          endpoint: "https://obsolete.invalid",
          hasKey: true,
        },
        encryptedKey: "obsolete-fixture",
        sessions: [session("2026-12-05T18:00:00Z")],
      }),
    );
    const store = new Store(directory);
    await store.load();
    expect(store.state.sessions).toHaveLength(1);
    expect(store.state.settings.dailyGoal).toBe(3);
    expect(store.state.settings.uiLanguage).toBe("ko");
    const disk = JSON.parse(
      await readFile(join(directory, "practice.json"), "utf8"),
    );
    expect(disk.version).toBe(2);
    expect(disk.encryptedKey).toBeUndefined();
    expect(disk.settings.cloudConsent).toBeUndefined();
  });
  it("serializes concurrent atomic writes and restores Unicode sessions", async () => {
    const directory = await mkdtemp(join(tmpdir(), "sayday-store-"));
    const store = new Store(directory);
    await store.load();
    store.state.sessions.push(session("2026-12-04T18:00:00Z"));
    const first = store.persist();
    store.state.sessions.push(session("2026-12-05T18:00:00Z"));
    const second = store.persist();
    await Promise.all([first, second]);
    const reloaded = new Store(directory);
    await reloaded.load();
    expect(reloaded.state.sessions).toHaveLength(2);
    expect(reloaded.state.sessions[1].reflection).toBe("조금씩.");
    expect(await readdir(directory)).toEqual(["practice.json"]);
  });
  it("restores English and safely defaults unsupported saved locales without losing the journal", async () => {
    const directory = await mkdtemp(join(tmpdir(), "sayday-locale-"));
    const store = new Store(directory);
    await store.load();
    store.state.settings.uiLanguage = "en";
    store.state.settings.showKorean = false;
    store.state.sessions.push(session("2026-12-05T18:00:00Z"));
    await store.persist();
    const restored = new Store(directory);
    await restored.load();
    expect(restored.state.settings.uiLanguage).toBe("en");
    const path = join(directory, "practice.json");
    const disk = JSON.parse(await readFile(path, "utf8"));
    disk.settings.uiLanguage = "unsupported";
    await writeFile(path, JSON.stringify(disk));
    const fallback = new Store(directory);
    await fallback.load();
    expect(fallback.state.settings.uiLanguage).toBe("ko");
    expect(fallback.state.settings.showKorean).toBe(false);
    expect(fallback.state.sessions).toHaveLength(1);
    expect(fallback.state.storageWarning).toBeUndefined();
  });
  it("preserves corrupt data before starting a recoverable empty store", async () => {
    const directory = await mkdtemp(join(tmpdir(), "sayday-recovery-"));
    await writeFile(join(directory, "practice.json"), "{invalid-json");
    const store = new Store(directory);
    await store.load();
    expect(store.state.storageWarning).toContain("복구용 사본");
    expect(store.state.sessions).toEqual([]);
    await store.persist();
    const backup = (await readdir(directory)).find((name) =>
      name.startsWith("practice-recovery-"),
    )!;
    expect(await readFile(join(directory, backup), "utf8")).toBe(
      "{invalid-json",
    );
  });
});
describe("honest progress in local calendar days", () => {
  it("counts activity and averages only actual model assessments", () => {
    const now = new Date(2026, 11, 5, 12);
    const yesterday = new Date(2026, 11, 4, 23);
    const today = new Date(2026, 11, 5, 1);
    const stats = practiceStats(
      [
        session(yesterday.toISOString()),
        session(today.toISOString()),
        session(today.toISOString()),
      ],
      now,
    );
    expect(stats.todayCount).toBe(2);
    expect(stats.streak).toBe(2);
    expect(stats.days).toBe(2);
    expect(stats.average).toBeNull();
    expect(stats.week.reduce((n, d) => n + d.count, 0)).toBe(3);
  });
  it("does not break a streak before the current day has been practiced", () => {
    const now = new Date(2026, 11, 5, 7);
    expect(
      practiceStats([session(new Date(2026, 11, 4, 12).toISOString())], now)
        .streak,
    ).toBe(1);
    expect(practiceStats([], now).streak).toBe(0);
    expect(dayKey(now)).toBe("2026-12-05");
  });
});
