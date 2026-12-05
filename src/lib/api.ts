import type { DesktopApi, AppState } from "./types";
// Web preview has no access to desktop storage, credentials or cloud assessment.
let preview: AppState = {
  settings: {
    dailyGoal: 3,
    showKorean: true,
    rate: 0.9,
    cloudConsent: false,
    endpoint: "",
    hasKey: false,
  },
  sessions: [],
};
const web: DesktopApi = {
  load: async () => {
    try {
      const saved = localStorage.getItem("sayday-preview");
      if (saved) {
        const { sessionSchema, settingsInputSchema } = await import("./schema");
        const data = JSON.parse(saved);
        preview = {
          settings: {
            ...preview.settings,
            ...settingsInputSchema.parse(data.settings),
          },
          sessions: data.sessions.map((s: unknown) => sessionSchema.parse(s)),
        };
      }
    } catch {
      /* Preview can recover from browser storage being unavailable. */
    }
    return structuredClone(preview);
  },
  saveSettings: async (input) => {
    if (input.apiKey || input.cloudConsent)
      throw new Error("음성 모델 연결은 맥 데스크톱 앱에서 사용할 수 있어요.");
    const { apiKey: _key, hasKey: _hasKey, ...settings } = input;
    preview.settings = { ...preview.settings, ...settings };
    save();
    return preview.settings;
  },
  saveSession: async (session) => {
    preview.sessions = [
      ...preview.sessions.filter((s) => s.id !== session.id),
      session,
    ].slice(-1000);
    save();
    return preview.sessions;
  },
  deleteSessions: async () => {
    preview.sessions = [];
    save();
  },
  exportSessions: async () => {
    const blob = new Blob(
      [JSON.stringify({ version: 1, sessions: preview.sessions }, null, 2)],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sayday-practice.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  },
  speak: async (text, rate) => {
    if (!("speechSynthesis" in window))
      throw new Error(
        "이 브라우저는 예문 음성을 지원하지 않아요. 맥 앱에서 연습해 주세요.",
      );
    speechSynthesis.cancel();
    await new Promise<void>((resolve, reject) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      u.rate = rate;
      u.voice =
        speechSynthesis.getVoices().find((v) => v.lang === "en-US") ?? null;
      u.onend = () => resolve();
      u.onerror = (e) =>
        e.error === "interrupted" || e.error === "canceled"
          ? resolve()
          : reject(new Error("예문 음성을 재생하지 못했어요."));
      speechSynthesis.speak(u);
    });
  },
  stopSpeaking: async () => {
    speechSynthesis.cancel();
  },
  assess: async () => {
    throw new Error("음성 모델 연결은 맥 앱에서 설정해 주세요.");
  },
  microphoneStatus: async () => "unknown",
  openMicrophoneSettings: async () => {},
};
function save() {
  const { hasKey: _hasKey, ...settings } = preview.settings;
  localStorage.setItem(
    "sayday-preview",
    JSON.stringify({ settings, sessions: preview.sessions }),
  );
}
export const api = window.sayday ?? web;
export const isDesktop = Boolean(window.sayday);
