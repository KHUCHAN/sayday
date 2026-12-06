import { useLocale, intlLocale, type UiLanguage } from "./lib/i18n";
import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  BookOpen,
  ChartNoAxesColumnIncreasing,
  CircleHelp,
  Home,
  Globe2,
  Settings2,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import type { AppState, Page, PracticeSession, Settings } from "./lib/types";
import { api, isDesktop } from "./lib/api";
import { cleanError } from "./lib/audio";
import { lessons, type Lesson } from "./lib/content";
import { Today, Library, Sounds, Progress } from "./components/Pages";
import { Studio } from "./components/Studio";
import { SettingsPage } from "./components/Settings";
import { AccentExplorer } from "./components/AccentExplorer";
import { PracticeGuide } from "./components/Guides";

const nav = [
  { id: "today", label: "Today", korean: "오늘의 연습", icon: Home },
  { id: "practice", label: "Practice", korean: "상황별 연습", icon: BookOpen },
  { id: "sounds", label: "Sound lab", korean: "소리 연습실", icon: AudioLines },
  {
    id: "accent",
    label: "Accent explorer",
    korean: "악센트 탐색",
    icon: Globe2,
  },
  {
    id: "progress",
    label: "My progress",
    korean: "나의 기록",
    icon: ChartNoAxesColumnIncreasing,
  },
] as const;
export function App() {
  const { t, language, setLanguage } = useLocale();
  const [languageSaving, setLanguageSaving] = useState(false);
  const [languageError, setLanguageError] = useState("");
  const languagePending = useRef(false);
  const [state, setState] = useState<AppState | null>(null);
  const [page, setPage] = useState<Page>("today");
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [help, setHelp] = useState(false);
  const content = useRef<HTMLElement>(null);
  useEffect(() => {
    let alive = true;
    api
      .load()
      .then((data) => {
        if (alive) {
          setState(data);
          setLanguage(data.settings.uiLanguage);
        }
      })
      .catch((e) => {
        if (alive) setError(cleanError(e));
      });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(id);
  }, [toast]);
  function navigate(next: Page) {
    if (busy) return;
    void api.stopSpeaking();
    setPage(next);
    setLesson(null);
    setHelp(false);
    content.current?.scrollTo(0, 0);
  }
  function start(value: Lesson = lessons[0]) {
    setLesson(value);
    setPage("practice");
    content.current?.scrollTo(0, 0);
  }
  async function saveSession(value: PracticeSession) {
    const sessions = await api.saveSession(value);
    setState((old) => old && { ...old, sessions });
    setToast("연습을 저장했어요. 오늘도 한 걸음 더!");
  }
  function updateSettings(settings: Settings) {
    setState((old) => old && { ...old, settings });
    setLanguage(settings.uiLanguage);
    setToast("설정을 저장했어요.");
  }
  async function changeLanguage(next: UiLanguage) {
    if (next === language || busy || languagePending.current) return;
    languagePending.current = true;
    setLanguageSaving(true);
    setLanguageError("");
    try {
      const settings = await api.saveSettings({ uiLanguage: next });
      setState((old) => old && { ...old, settings });
      setLanguage(settings.uiLanguage);
    } catch {
      setLanguageError("언어를 변경하지 못했어요. 다시 시도해 주세요.");
    } finally {
      languagePending.current = false;
      setLanguageSaving(false);
    }
  }
  const date = new Intl.DateTimeFormat(intlLocale(language), {
    month: "short",
    day: "numeric",
    weekday: "short",
  }).format(new Date());
  if (error && !state)
    return (
      <main className="fatal">
        <Sun size={48} />
        <h1>{t("앱을 불러오지 못했어요")}</h1>
        <p>{t(error)}</p>
        <button className="button primary" onClick={() => location.reload()}>
          {t("다시 불러오기")}
        </button>
      </main>
    );
  if (!state)
    return (
      <main className="fatal" aria-busy="true">
        <Sun className="loading-sun" size={44} />
        <p>{t("연습실을 준비하고 있어요…")}</p>
      </main>
    );
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        {t("본문으로 건너뛰기")}
      </a>
      <aside className="sidebar" aria-label={t("메인 메뉴")}>
        <div className="titlebar-space" />
        <a
          className="brand"
          href="#today"
          onClick={(e) => {
            e.preventDefault();
            navigate("today");
          }}
          aria-label={t("Sayday 홈")}
        >
          <span className="brand-mark">
            <span />
            <span />
          </span>
          sayday<span className="brand-period">.</span>
        </a>
        <div className="sidebar-label">A LITTLE CLEARER, EVERY DAY</div>
        <nav>
          {nav.map((item) => (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              disabled={busy}
              className={`nav-link ${page === item.id ? "active" : ""}`}
              aria-current={page === item.id ? "page" : undefined}
              title={
                busy
                  ? t("녹음 또는 평가를 마친 후 이동할 수 있어요.")
                  : t(item.korean)
              }
            >
              <item.icon size={21} strokeWidth={1.8} />
              <span>
                {item.label}
                {language === "ko" && <small>{item.korean}</small>}
              </span>
              {page === item.id && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className={`nav-link ${page === "settings" ? "active" : ""}`}
            disabled={busy}
            onClick={() => navigate("settings")}
            aria-current={page === "settings" ? "page" : undefined}
          >
            <Settings2 size={21} />
            <span>
              Settings{language === "ko" && <small>{t("연습 환경")}</small>}
            </span>
          </button>
          <div className="local-status">
            <span className="status-dot" />
            {isDesktop ? t("기기 안에서 분석") : "Browser preview"}
            <span className="version">v1.6</span>
          </div>
        </div>
      </aside>
      <main
        id="main-content"
        tabIndex={-1}
        ref={content}
        className="main-content"
      >
        <header className="topbar">
          <span className="eyebrow">YOUR EVERYDAY SPEAKING STUDIO</span>
          <div className="topbar-right">
            <div
              className="language-switch"
              role="group"
              aria-label={t("화면 언어 선택")}
              aria-busy={languageSaving}
            >
              {(["ko", "en"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  lang={value}
                  aria-pressed={language === value}
                  disabled={busy || languageSaving}
                  title={
                    busy
                      ? t("녹음 또는 평가를 마친 후 이동할 수 있어요.")
                      : undefined
                  }
                  onClick={() => void changeLanguage(value)}
                >
                  {value === "ko" ? "한국어" : "English"}
                </button>
              ))}
            </div>
            <span className="topbar-date">{date}</span>
            <span className="topbar-divider" />
            <button
              className="icon-button"
              aria-label={t("연습 방법 보기")}
              aria-haspopup="dialog"
              aria-expanded={help}
              disabled={busy}
              onClick={() => setHelp((v) => !v)}
            >
              <CircleHelp size={20} />
            </button>
          </div>
        </header>
        {languageError && (
          <p className="error-message language-error" role="alert">
            {t(languageError)}
          </p>
        )}
        {!isDesktop && (
          <div className="preview-banner">
            {t(
              "웹 미리보기 · 모델 연결과 macOS 음성은 데스크톱 앱에서 사용할 수 있어요.",
            )}
          </div>
        )}
        {state.storageWarning && (
          <div role="status" className="notice">
            {t(state.storageWarning)}
          </div>
        )}
        <div
          className="page-content"
          key={page === "practice" && lesson ? `studio-${lesson.id}` : page}
        >
          {page === "today" && (
            <Today
              sessions={state.sessions}
              settings={state.settings}
              start={start}
              navigate={navigate}
            />
          )}
          {page === "practice" &&
            (lesson ? (
              <Studio
                lesson={lesson}
                settings={state.settings}
                sessions={state.sessions}
                saveSession={saveSession}
                back={() => setLesson(null)}
                setBusy={setBusy}
                openSettings={() => navigate("settings")}
              />
            ) : (
              <Library start={start} />
            ))}
          {page === "sounds" && (
            <Sounds start={start} settings={state.settings} />
          )}
          {page === "accent" && (
            <AccentExplorer settings={state.settings} setBusy={setBusy} />
          )}
          {page === "progress" && (
            <Progress
              sessions={state.sessions}
              settings={state.settings}
              start={start}
            />
          )}
          {page === "settings" && (
            <SettingsPage
              settings={state.settings}
              onSave={updateSettings}
              onLanguageChange={changeLanguage}
              languageSaving={languageSaving}
              onDelete={() => {
                setState((old) => old && { ...old, sessions: [] });
                setToast("연습 기록을 삭제했어요.");
              }}
            />
          )}
        </div>
      </main>
      <PracticeGuide open={help} onClose={() => setHelp(false)} />
      {toast && (
        <div className="toast" role="status">
          <Sparkles size={18} />
          {t(toast)}
          <button
            className="icon-button"
            aria-label={t("알림 닫기")}
            onClick={() => setToast("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
