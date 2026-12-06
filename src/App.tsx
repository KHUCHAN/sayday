import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  AudioLines,
  BookOpen,
  ChartNoAxesColumnIncreasing,
  ChevronRight,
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
        if (alive) setState(data);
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
    setToast("설정을 저장했어요.");
  }
  const date = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    weekday: "short",
  }).format(new Date());
  if (error && !state)
    return (
      <main className="fatal">
        <Sun size={48} />
        <h1>앱을 불러오지 못했어요</h1>
        <p>{error}</p>
        <button className="button primary" onClick={() => location.reload()}>
          다시 불러오기
        </button>
      </main>
    );
  if (!state)
    return (
      <main className="fatal" aria-busy="true">
        <Sun className="loading-sun" size={44} />
        <p>연습실을 준비하고 있어요…</p>
      </main>
    );
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        본문으로 건너뛰기
      </a>
      <aside className="sidebar" aria-label="메인 메뉴">
        <div className="titlebar-space" />
        <a
          className="brand"
          href="#today"
          onClick={(e) => {
            e.preventDefault();
            navigate("today");
          }}
          aria-label="Sayday 홈"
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
                  ? "녹음 또는 평가를 마친 후 이동할 수 있어요."
                  : item.korean
              }
            >
              <item.icon size={21} strokeWidth={1.8} />
              <span>
                {item.label}
                <small>{item.korean}</small>
              </span>
              {page === item.id && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="tiny-sun">
            <Sun size={22} />
          </span>
          <p>
            Your voice.
            <br />
            <strong>A little more you.</strong>
          </p>
          <span>잘하는 것보다, 매일 조금씩.</span>
        </div>
        <div className="sidebar-bottom">
          <button
            className={`nav-link ${page === "settings" ? "active" : ""}`}
            disabled={busy}
            onClick={() => navigate("settings")}
            aria-current={page === "settings" ? "page" : undefined}
          >
            <Settings2 size={21} />
            <span>
              Settings<small>연습 환경</small>
            </span>
          </button>
          <div className="local-status">
            <span className="status-dot" />
            {isDesktop ? "Made for your Mac" : "Browser preview"}
            <span className="version">v1.2</span>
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
            <span>{date}</span>
            <span className="topbar-divider" />
            <button
              className="icon-button"
              aria-label="연습 방법 보기"
              aria-expanded={help}
              onClick={() => setHelp((v) => !v)}
            >
              <CircleHelp size={20} />
            </button>
          </div>
        </header>
        {!isDesktop && (
          <div className="preview-banner">
            웹 미리보기 · 모델 연결과 macOS 음성은 데스크톱 앱에서 사용할 수
            있어요.
          </div>
        )}
        {state.storageWarning && (
          <div role="status" className="notice">
            {state.storageWarning}
          </div>
        )}
        {help && (
          <section className="help-panel">
            <button
              className="icon-button"
              aria-label="도움말 닫기"
              onClick={() => setHelp(false)}
            >
              <X size={18} />
            </button>
            <h2>작게 시작해 보세요.</h2>
            <p>
              ① 예문을 듣고 ② 30초 안으로 따라 말한 뒤 ③ 내 녹음을 들으며
              비교하세요. 마이크를 사용할 수 없다면 음성 파일을 가져올 수
              있어요. 무료 발음 평가를 누르면 맥에 내장된 모델이 분석해요.
            </p>
          </section>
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
              onDelete={() => {
                setState((old) => old && { ...old, sessions: [] });
                setToast("연습 기록을 삭제했어요.");
              }}
            />
          )}
        </div>
        <footer className="app-footer">
          <span>
            <span className="footer-spark">✳</span> A little practice goes a
            long way.
          </span>
          <span>
            미국 생활 영어 · 한국어 코칭 <ArrowUpRight size={13} />
          </span>
        </footer>
      </main>
      {toast && (
        <div className="toast" role="status">
          <Sparkles size={18} />
          {toast}
          <button
            className="icon-button"
            aria-label="알림 닫기"
            onClick={() => setToast("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
