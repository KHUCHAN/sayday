import { useLocale, intlLocale } from "../lib/i18n";
import { useState } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronRight,
  Coffee,
  GraduationCap,
  Globe2,
  House,
  Mic,
  Search,
  ShoppingBag,
  Sparkles,
  Sun,
  Users,
  Volume2,
} from "lucide-react";
import { lessons, sounds, type Lesson } from "../lib/content";
import type { Page, PracticeSession, Settings } from "../lib/types";
import { practiceStats, dayKey } from "../lib/progress";
import { api } from "../lib/api";
import { cleanError } from "../lib/audio";
import { Dialog } from "./Dialog";
export const lessonIcons = {
  coffee: Coffee,
  people: Users,
  school: GraduationCap,
  work: BriefcaseBusiness,
  shop: ShoppingBag,
  home: House,
};
export function LessonRow({
  lesson,
  start,
  index,
}: {
  lesson: Lesson;
  start: (l: Lesson) => void;
  index?: number;
}) {
  const { t, language } = useLocale();
  const Icon = lessonIcons[lesson.icon];
  return (
    <button className="lesson-row" onClick={() => start(lesson)}>
      <span className={`topic-icon ${lesson.color}`}>
        <Icon size={24} strokeWidth={1.6} />
      </span>
      <span className="lesson-row-copy">
        <strong>{lesson.title}</strong>
        <span>{t(lesson.description)}</span>
      </span>
      <span className="topic-tag">{lesson.category}</span>
      <span className="lesson-duration">3 sentences</span>
      <ArrowRight className="row-arrow" size={20} />
    </button>
  );
}
function Week({
  sessions,
  goal,
}: {
  sessions: PracticeSession[];
  goal: number;
}) {
  const { t, language } = useLocale();
  const stats = practiceStats(sessions);
  return (
    <div className="week-days" aria-label={t("이번 주 연습 기록")}>
      {stats.week.map(({ date, count }) => (
        <div key={dayKey(date)} className="week-day">
          <span>
            {new Intl.DateTimeFormat(intlLocale(language), {
              weekday: "narrow",
            }).format(date)}
          </span>
          <span
            className={`day-circle ${count >= goal ? "complete" : count ? "partial" : ""} ${dayKey(date) === dayKey(new Date()) ? "is-today" : ""}`}
            title={t(count === 1 ? "{date}: 한 번 연습" : "{date}: {count}회", {
              date: new Intl.DateTimeFormat(intlLocale(language), {
                month: "long",
                day: "numeric",
              }).format(date),
              count,
            })}
          >
            {count >= goal ? <Check size={15} /> : count || <span />}
          </span>
        </div>
      ))}
    </div>
  );
}
export function Today({
  sessions,
  settings,
  start,
  navigate,
}: {
  sessions: PracticeSession[];
  settings: Settings;
  start: (l?: Lesson) => void;
  navigate: (p: Page) => void;
}) {
  const { t, language } = useLocale();
  const stats = practiceStats(sessions);
  const next =
    lessons.find((l) => !sessions.some((s) => s.lessonId === l.id)) ??
    lessons[0];
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="kicker">
            <Sun size={16} /> HELLO, A NEW DAY
          </span>
          <h1>
            Make yourself heard<span className="text-sun">.</span>
          </h1>
        </div>
        <span className="language-pill">🇺🇸 American English</span>
      </div>
      <div className="today-grid">
        <section className="hero">
          <div className="hero-copy">
            <span className="hero-label">{t("오늘의 추천")}</span>
            <h2>{next.title}</h2>
            <p lang="en">{next.sentences[0].text}</p>
            <button className="button primary" onClick={() => start(next)}>
              {t("오늘의 연습 시작하기 ")}
              <ArrowRight size={18} />
            </button>
            <span className="hero-meta">
              {t("3문장 ")}
              <span>·</span>
              {t(" 약 3분")}
            </span>
            <button
              className="hero-accent-link"
              onClick={() => navigate("accent")}
            >
              <Globe2 size={16} />
              {t(" 내 악센트 살펴보기 ")}
              <ArrowRight size={15} />
            </button>
          </div>
          <div className="hero-art" aria-hidden="true">
            <img
              src="assets/practice-companion-v1.png"
              width="720"
              height="720"
              alt=""
            />
          </div>
        </section>
        <section className="week-panel">
          <div className="section-label">
            <CalendarDays size={18} />
            <h2>{t("이번 주 연습")}</h2>
          </div>
          <Week sessions={sessions} goal={settings.dailyGoal} />
          <div className="week-message">
            <h3>
              {stats.streak
                ? t("{count}일째 연습 중", { count: stats.streak })
                : t("오늘, 첫 문장부터.")}
            </h3>
            <p>
              {stats.todayCount
                ? t(
                    stats.todayCount === 1
                      ? "오늘 한 문장 완료"
                      : "오늘 {count}문장 완료",
                    { count: stats.todayCount },
                  )
                : t("아직 연습 기록이 없어요.")}
            </p>
          </div>
          <div className="goal-line">
            <span>{t("오늘의 목표")}</span>
            <strong>
              {Math.min(stats.todayCount, settings.dailyGoal)}{" "}
              <span>/ {settings.dailyGoal} sentences</span>
            </strong>
          </div>
          <div className="goal-track">
            <span
              style={{
                transform: `scaleX(${Math.min(stats.todayCount / settings.dailyGoal, 1)})`,
              }}
            />
          </div>
        </section>
      </div>
      <section className="topics-section">
        <div className="section-heading">
          <div>
            <h2>{t("다른 상황도 연습해 볼까요?")}</h2>
          </div>
          <button className="text-button" onClick={() => navigate("practice")}>
            {t("모든 연습 보기 ")}
            <ArrowRight size={16} />
          </button>
        </div>
        <div className="topic-list">
          {lessons.slice(0, 3).map((l) => (
            <LessonRow key={l.id} lesson={l} start={start} />
          ))}
        </div>
      </section>
      <button className="sound-teaser" onClick={() => navigate("sounds")}>
        <span className="sound-symbol">/θ/</span>
        <span>
          <strong>A tiny sound. A big difference.</strong>
          <span>
            {t("think와 sink, 어떻게 다를까요? 소리 연습실에서 알아보세요.")}
          </span>
        </span>
        <span className="teaser-link">
          Sound lab <ArrowRight size={17} />
        </span>
      </button>
    </>
  );
}
export function Library({ start }: { start: (l: Lesson) => void }) {
  const { t, language } = useLocale();
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [custom, setCustom] = useState("");
  const [editing, setEditing] = useState(false);
  const filtered = lessons.filter(
    (l) =>
      (filter === "All" || l.category === filter) &&
      `${l.title} ${t(l.description)} ${l.sentences.map((s) => s.text).join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            Life happens in English<span className="text-sun">.</span>
          </h1>
          <p>{t("지금 나에게 필요한 상황부터 골라보세요.")}</p>
        </div>
        <span className="page-count">6 topics · 18 sentences</span>
      </div>
      <div className="library-tools">
        <div className="filter-tabs" aria-label={t("상황별 필터")}>
          {["All", "Daily life", "Connection", "Campus", "Work"].map((f) => (
            <button
              key={f}
              aria-pressed={f === filter}
              className={f === filter ? "selected" : ""}
              onClick={() => setFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>
        <label className="search">
          <Search size={18} />
          <input
            aria-label={t("연습 검색")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("어떤 순간을 연습할까요?")}
          />
        </label>
      </div>
      <div className="library-grid">
        {filtered.map((l) => {
          const Icon = lessonIcons[l.icon];
          const sound = sounds.find((s) => s.id === l.soundId)!;
          return (
            <button
              className={`lesson-card ${l.color}`}
              key={l.id}
              onClick={() => start(l)}
            >
              <div className="lesson-card-top">
                <span className="topic-tag">{l.category}</span>
                <span>3 sentences</span>
              </div>
              <Icon className="lesson-card-art" size={54} strokeWidth={1.3} />
              <h2>{l.title}</h2>
              <p>{t(l.description)}</p>
              <div className="lesson-card-bottom">
                <span>
                  {sound.symbol} <span>· {sound.title}</span>
                </span>
                <span className="circle-arrow">
                  <ArrowRight size={18} />
                </span>
              </div>
            </button>
          );
        })}
      </div>
      {!filtered.length && (
        <div className="empty-state">
          <Search size={34} />
          <h2>{t("아직 그런 연습은 없어요.")}</h2>
          <p>{t("다른 검색어를 쓰거나 직접 문장을 추가해 보세요.")}</p>
          <button
            className="button secondary"
            onClick={() => {
              setQuery("");
              setFilter("All");
            }}
          >
            {t("전체 연습 보기")}
          </button>
        </div>
      )}
      <section className="custom-practice">
        <div>
          <h2>{t("내가 하고 싶은 말로.")}</h2>
          <p>{t("영어 한 문장을 직접 입력해요.")}</p>
        </div>
        <button
          className="button secondary"
          onClick={() => setEditing((v) => !v)}
          aria-expanded={editing}
        >
          {t("내 문장 연습하기 ")}
          <ArrowRight size={17} />
        </button>
        <Dialog
          open={editing}
          onClose={() => setEditing(false)}
          title={t("내 문장 연습하기")}
          closeLabel={t("문장 입력 닫기")}
          initialFocus="#custom-text"
        >
          <form
            className="custom-editor"
            onSubmit={(e) => {
              e.preventDefault();
              if (custom.trim().length < 3) return;
              start({
                id: "custom",
                title: "My own words",
                description: "내가 고른 문장으로 연습해요.",
                category: "Personal",
                color: "yellow",
                icon: "people",
                soundId: "stress",
                sentences: [
                  {
                    text: custom.trim(),
                    korean: "내가 하고 싶은 말, 내 목소리로.",
                    focus: "중요한 단어를 골라 조금 더 또렷하게 말해보세요.",
                  },
                ],
              });
            }}
          >
            <label htmlFor="custom-text">{t("연습할 영어 문장")}</label>
            <textarea
              id="custom-text"
              value={custom}
              maxLength={300}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="I would love to tell you about my project."
              required
              minLength={3}
            />
            <div className="custom-editor-actions">
              <span>
                {custom.length}
                {t("/300 · 30초 이내로 말할 수 있는 영어 문장")}
              </span>
              <button
                type="button"
                className="button secondary"
                onClick={() => setEditing(false)}
              >
                {t("취소")}
              </button>
              <button
                className="button primary"
                disabled={custom.trim().length < 3}
              >
                {t("이 문장으로 시작 ")}
                <ArrowRight size={16} />
              </button>
            </div>
          </form>
        </Dialog>
      </section>
    </>
  );
}
export function Sounds({
  start,
  settings,
}: {
  start: (l: Lesson) => void;
  settings: Settings;
}) {
  const { t, language } = useLocale();
  const [selected, setSelected] = useState(sounds[0]);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  async function play(text: string) {
    setError("");
    setPlaying(true);
    try {
      await api.speak(text, settings.rate);
    } catch (e) {
      setError(cleanError(e));
    } finally {
      setPlaying(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            Little sounds. Big clarity<span className="text-sun">.</span>
          </h1>
          <p>{t("혀와 입술의 작은 차이부터, 한국어로 차근차근.")}</p>
        </div>
      </div>
      <div className="sound-layout">
        <div className="sound-selector" aria-label={t("발음 선택")}>
          {sounds.map((s) => (
            <button
              key={s.id}
              className={`sound-option ${selected.id === s.id ? "selected" : ""}`}
              aria-pressed={selected.id === s.id}
              onClick={() => {
                void api.stopSpeaking();
                setSelected(s);
              }}
            >
              <span className={`sound-tile ${s.color}`}>{s.symbol}</span>
              <span>
                <strong>{s.title}</strong>
                <small>{s.contrast}</small>
              </span>
              <ChevronRight size={18} />
            </button>
          ))}
        </div>
        <section className="sound-detail">
          <div className={`big-phoneme ${selected.color}`}>
            {selected.symbol}
            <span className="phoneme-star">✦</span>
          </div>
          <h2>{selected.title}</h2>
          <p className="sound-instruction">{t(selected.instruction)}</p>
          <div className="cue">
            <Sparkles size={19} />
            <span>{t(selected.cue)}</span>
          </div>
          <h3>Listen for the difference</h3>
          <button
            className="contrast-button"
            disabled={playing}
            onClick={() => void play(selected.contrast.replace("·", ", "))}
          >
            <Volume2 size={20} />
            {selected.contrast}
            <span>{playing ? t("듣는 중…") : t("비교해서 듣기")}</span>
          </button>
          <div className="example-words">
            {selected.examples.map((word) => (
              <button
                key={word}
                disabled={playing}
                onClick={() => void play(word)}
              >
                {word}
                <Volume2 size={14} />
              </button>
            ))}
          </div>
          {error && (
            <p className="error-message" role="alert">
              {t(error)}
            </p>
          )}
          <button
            className="button primary"
            onClick={() =>
              start(lessons.find((l) => l.soundId === selected.id)!)
            }
          >
            {t("문장 속에서 연습하기 ")}
            <ArrowRight size={18} />
          </button>
        </section>
      </div>
    </>
  );
}
export function Progress({
  sessions,
  settings,
  start,
}: {
  sessions: PracticeSession[];
  settings: Settings;
  start: (l?: Lesson) => void;
}) {
  const { t, language } = useLocale();
  const stats = practiceStats(sessions);
  const [filter, setFilter] = useState("all");
  const filtered = [...sessions]
    .reverse()
    .filter((s) => filter === "all" || s.mode === filter);
  const [expanded, setExpanded] = useState<string | null>(null);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            Look how far you've come<span className="text-sun">.</span>
          </h1>
        </div>
      </div>
      <div className="progress-summary">
        <div>
          <span>{t("연습한 문장")}</span>
          <strong>
            {sessions.length}
            <small>sentences</small>
          </strong>
        </div>
        <div>
          <span>{t("함께한 날")}</span>
          <strong>
            {stats.days}
            <small>days</small>
          </strong>
        </div>
        <div>
          <span>{t("연속 연습")}</span>
          <strong>
            {stats.streak}
            <small>day streak</small>
          </strong>
        </div>
        <div>
          <span>{t("모델 발음 점수 평균")}</span>
          <strong>
            {stats.average ?? "—"}
            <small>
              {stats.average === null ? t("아직 모델 평가 없음") : "/ 100"}
            </small>
          </strong>
        </div>
      </div>
      <section className="progress-week">
        <div>
          <h2>{t("이번 주 연습")}</h2>
          <p>
            {t(
              settings.dailyGoal === 1
                ? "하루 한 문장, 내 속도에 맞춰서."
                : "하루 {count}문장, 내 속도에 맞춰서.",
              { count: settings.dailyGoal },
            )}
          </p>
        </div>
        <Week sessions={sessions} goal={settings.dailyGoal} />
      </section>
      <div className="section-heading">
        <h2>Your practice journal</h2>
        <div className="filter-tabs small-tabs">
          {[
            { id: "all", name: t("전체") },
            { id: "self", name: t("직접 비교") },
            { id: "local", name: t("무료 발음 평가") },
          ].map((f) => (
            <button
              key={f.id}
              className={filter === f.id ? "selected" : ""}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.name}
            </button>
          ))}
        </div>
      </div>
      {!filtered.length ? (
        <div className="empty-state journal-empty">
          <img
            className="journal-illustration"
            src="assets/practice-companion-v1.png"
            width="180"
            height="180"
            alt=""
          />
          <h2>
            {sessions.length
              ? t("아직 이 방식의 기록은 없어요.")
              : t("아직 저장한 연습이 없어요.")}
          </h2>
          <p>{t("연습 후 저장하면 여기에 모여요.")}</p>
          <button className="button primary" onClick={() => start()}>
            {t("첫 문장 연습하기 ")}
            <ArrowRight size={17} />
          </button>
        </div>
      ) : (
        <div className="journal-list">
          {filtered.map((s) => (
            <article className="journal-entry" key={s.id}>
              <button
                className="journal-toggle"
                aria-expanded={expanded === s.id}
                onClick={() => setExpanded(expanded === s.id ? null : s.id)}
              >
                <span
                  className={`journal-icon ${s.mode !== "self" ? "mint" : "yellow"}`}
                >
                  {s.mode !== "self" ? (
                    <Sparkles size={21} />
                  ) : (
                    <Mic size={21} />
                  )}
                </span>
                <span className="journal-copy">
                  <strong>{s.text}</strong>
                  <small>
                    {new Intl.DateTimeFormat(intlLocale(language), {
                      month: "long",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    }).format(new Date(s.createdAt))}{" "}
                    · {s.duration.toFixed(1)}
                    {t("초 ·")}{" "}
                    {s.mode !== "self"
                      ? t("로컬 모델 피드백")
                      : t("직접 듣고 비교")}
                  </small>
                </span>
                <span className="journal-score">
                  {s.assessment
                    ? s.assessment.retryRecommended
                      ? t("재녹음 권장")
                      : `${Math.round(s.assessment.pronunciation)}/100`
                    : "Self-review"}
                </span>
                <ChevronRight size={18} />
              </button>
              {expanded === s.id && (
                <div className="journal-details">
                  <p>
                    {s.reflection ||
                      t("한 번 더 말하며 조금씩 익숙해져 보세요.")}
                  </p>
                  {s.assessment && (
                    <p>
                      {t("정확도 ")}
                      {s.assessment.accuracy}
                      {t(" · 유창성")} {s.assessment.fluency}
                      {t(" · 완성도")} {s.assessment.completeness}
                    </p>
                  )}
                  <span className="muted small">
                    {t(
                      "개인정보 보호를 위해 녹음 파일은 기록에 저장하지 않아요.",
                    )}
                  </span>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
