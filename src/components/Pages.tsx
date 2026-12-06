import { useState } from "react";
import {
  ArrowRight,
  AudioLines,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronRight,
  Coffee,
  Ear,
  GraduationCap,
  House,
  Leaf,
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
  const Icon = lessonIcons[lesson.icon];
  return (
    <button className="lesson-row" onClick={() => start(lesson)}>
      <span className={`topic-icon ${lesson.color}`}>
        <Icon size={24} strokeWidth={1.6} />
      </span>
      <span className="lesson-row-copy">
        <strong>{lesson.title}</strong>
        <span>{lesson.description}</span>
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
  const stats = practiceStats(sessions);
  return (
    <div className="week-days" aria-label="이번 주 연습 기록">
      {stats.week.map(({ date, count }) => (
        <div key={dayKey(date)} className="week-day">
          <span>
            {new Intl.DateTimeFormat("en-US", { weekday: "narrow" }).format(
              date,
            )}
          </span>
          <span
            className={`day-circle ${count >= goal ? "complete" : count ? "partial" : ""} ${dayKey(date) === dayKey(new Date()) ? "is-today" : ""}`}
            title={`${new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" }).format(date)}: ${count}회`}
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
          <p>오늘의 작은 연습이, 내일의 자신감으로.</p>
        </div>
        <span className="language-pill">🇺🇸 American English</span>
      </div>
      <div className="today-grid">
        <section className="hero">
          <div className="hero-copy">
            <span className="hero-label">
              <Sparkles size={14} /> YOUR DAILY DOSE OF CONFIDENCE
            </span>
            <h2>
              Small practice.
              <br />
              Real confidence.
            </h2>
            <p>
              커피 한 잔을 주문하는 순간부터.
              <br />내 목소리로, 조금 더 자연스럽게.
            </p>
            <button className="button primary" onClick={() => start(next)}>
              오늘의 연습 시작하기 <ArrowRight size={18} />
            </button>
            <span className="hero-meta">
              3 sentences <span>·</span> about 3 minutes <span>·</span> at your
              pace
            </span>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="speech-sun">
              <span className="sun-eye left" />
              <span className="sun-eye right" />
              <span className="sun-smile" />
              <span className="sun-cheek one" />
              <span className="sun-cheek two" />
            </div>
            <div className="art-burst b1" />
            <div className="art-burst b2" />
            <div className="art-burst b3" />
            <span className="art-star a1">✦</span>
            <span className="art-star a2">✳</span>
            <span className="art-sticker">you've got this!</span>
            <div className="art-shadow" />
          </div>
        </section>
        <section className="week-panel">
          <div className="section-label">
            <CalendarDays size={18} />
            <h2>This week, for you</h2>
          </div>
          <Week sessions={sessions} goal={settings.dailyGoal} />
          <div className="week-message">
            <span className="week-flower">
              <Leaf size={28} strokeWidth={1.5} />
            </span>
            <h3>
              {stats.streak
                ? `${stats.streak} day${stats.streak > 1 ? "s" : ""}. Keep growing.`
                : "Every voice starts somewhere."}
            </h3>
            <p>
              {stats.todayCount
                ? `오늘 ${stats.todayCount}문장을 연습했어요. 작은 노력이 쌓이고 있어요.`
                : "완벽하지 않아도 괜찮아요.\n첫 문장부터 함께 시작해요."}
            </p>
          </div>
          <div className="goal-line">
            <span>오늘의 목표</span>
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
        <section className="workflow-strip" aria-label="연습 순서">
          {[
            {
              title: "Listen",
              text: "먼저, 귀로 익히고",
              icon: Ear,
              color: "mint",
            },
            {
              title: "Speak",
              text: "내 목소리로 말하고",
              icon: Mic,
              color: "peach",
            },
            {
              title: "Reflect",
              text: "듣고, 조금 더 또렷하게",
              icon: Sparkles,
              color: "mint",
            },
          ].map((step, i) => (
            <div className="workflow-step" key={step.title}>
              <span className={`step-icon ${step.color}`}>
                <step.icon size={23} />
              </span>
              <div>
                <strong>{step.title}</strong>
                <span>{step.text}</span>
              </div>
              {i < 2 && <ArrowRight size={17} className="step-arrow" />}
            </div>
          ))}
        </section>
      </div>
      <section className="topics-section">
        <div className="section-heading">
          <div>
            <h2>A little more everyday.</h2>
            <p>미국 생활에서 자주 만나는 순간을 연습해 보세요.</p>
          </div>
          <button className="text-button" onClick={() => navigate("practice")}>
            모든 연습 보기 <ArrowRight size={16} />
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
            think와 sink, 어떻게 다를까요? 소리 연습실에서 알아보세요.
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
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [custom, setCustom] = useState("");
  const [editing, setEditing] = useState(false);
  const filtered = lessons.filter(
    (l) =>
      (filter === "All" || l.category === filter) &&
      `${l.title} ${l.description} ${l.sentences.map((s) => s.text).join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="kicker">A SENTENCE FOR EVERY MOMENT</span>
          <h1>
            Life happens in English<span className="text-sun">.</span>
          </h1>
          <p>지금 나에게 필요한 상황부터 골라보세요.</p>
        </div>
        <span className="page-count">6 topics · 18 sentences</span>
      </div>
      <div className="library-tools">
        <div className="filter-tabs" aria-label="상황별 필터">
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
            aria-label="연습 검색"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="어떤 순간을 연습할까요?"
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
              <p>{l.description}</p>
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
          <h2>아직 그런 연습은 없어요.</h2>
          <p>다른 검색어를 쓰거나 직접 문장을 추가해 보세요.</p>
          <button
            className="button secondary"
            onClick={() => {
              setQuery("");
              setFilter("All");
            }}
          >
            전체 연습 보기
          </button>
        </div>
      )}
      <section className="custom-practice">
        <div>
          <h2>Your words, your practice.</h2>
          <p>내가 정말 하고 싶은 말이 있다면, 직접 연습해 보세요.</p>
        </div>
        <button
          className="button secondary"
          onClick={() => setEditing((v) => !v)}
          aria-expanded={editing}
        >
          내 문장 연습하기 <ArrowRight size={17} />
        </button>
        {editing && (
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
            <label htmlFor="custom-text">연습할 영어 문장</label>
            <textarea
              id="custom-text"
              value={custom}
              maxLength={300}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="I would love to tell you about my project."
              required
              minLength={3}
            />
            <div>
              <span>
                {custom.length}/300 · 30초 이내로 말할 수 있는 영어 문장
              </span>
              <button
                className="button primary"
                disabled={custom.trim().length < 3}
              >
                이 문장으로 시작 <ArrowRight size={16} />
              </button>
            </div>
          </form>
        )}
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
          <span className="kicker">
            <AudioLines size={15} /> LET'S MAKE SOME SOUND
          </span>
          <h1>
            Little sounds. Big clarity<span className="text-sun">.</span>
          </h1>
          <p>혀와 입술의 작은 차이부터, 한국어로 차근차근.</p>
        </div>
      </div>
      <div className="sound-layout">
        <div className="sound-selector" aria-label="발음 선택">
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
          <span className="kicker">LET'S TAKE IT SLOW</span>
          <div className={`big-phoneme ${selected.color}`}>
            {selected.symbol}
            <span className="phoneme-star">✦</span>
          </div>
          <h2>{selected.title}</h2>
          <p className="sound-instruction">{selected.instruction}</p>
          <div className="cue">
            <Sparkles size={19} />
            <span>{selected.cue}</span>
          </div>
          <h3>Listen for the difference</h3>
          <button
            className="contrast-button"
            disabled={playing}
            onClick={() => void play(selected.contrast.replace("·", ", "))}
          >
            <Volume2 size={20} />
            {selected.contrast}
            <span>{playing ? "듣는 중…" : "비교해서 듣기"}</span>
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
              {error}
            </p>
          )}
          <button
            className="button primary"
            onClick={() =>
              start(lessons.find((l) => l.soundId === selected.id)!)
            }
          >
            문장 속에서 연습하기 <ArrowRight size={18} />
          </button>
          <p className="muted small">
            예문은 macOS 음성으로 재생해요. 사람마다 자연스러운 발음에는 차이가
            있어요.
          </p>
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
          <span className="kicker">EVERY SMALL STEP COUNTS</span>
          <h1>
            Look how far you've come<span className="text-sun">.</span>
          </h1>
          <p>완벽한 하루보다, 꾸준히 돌아오는 나를 응원해요.</p>
        </div>
      </div>
      <div className="progress-summary">
        <div>
          <span>연습한 문장</span>
          <strong>
            {sessions.length}
            <small>sentences</small>
          </strong>
        </div>
        <div>
          <span>함께한 날</span>
          <strong>
            {stats.days}
            <small>days</small>
          </strong>
        </div>
        <div>
          <span>연속 연습</span>
          <strong>
            {stats.streak}
            <small>day streak</small>
          </strong>
        </div>
        <div>
          <span>모델 발음 점수 평균</span>
          <strong>
            {stats.average ?? "—"}
            <small>
              {stats.average === null ? "아직 모델 평가 없음" : "/ 100"}
            </small>
          </strong>
        </div>
      </div>
      <section className="progress-week">
        <div>
          <h2>A week of little wins.</h2>
          <p>하루 {settings.dailyGoal}문장, 내 속도에 맞춰서.</p>
        </div>
        <Week sessions={sessions} goal={settings.dailyGoal} />
      </section>
      <div className="section-heading">
        <h2>Your practice journal</h2>
        <div className="filter-tabs small-tabs">
          {[
            { id: "all", name: "전체" },
            { id: "self", name: "직접 비교" },
            { id: "local", name: "무료 발음 평가" },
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
          <span className="empty-flower">✳</span>
          <h2>
            {sessions.length
              ? "아직 이 방식의 기록은 없어요."
              : "Your story starts with one sentence."}
          </h2>
          <p>녹음을 듣고 연습을 저장하면, 여기에 나만의 기록이 쌓여요.</p>
          <button className="button primary" onClick={() => start()}>
            첫 문장 연습하기 <ArrowRight size={17} />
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
                    {new Intl.DateTimeFormat("ko-KR", {
                      month: "long",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    }).format(new Date(s.createdAt))}{" "}
                    · {s.duration.toFixed(1)}초 ·{" "}
                    {s.mode !== "self" ? "로컬 모델 피드백" : "직접 듣고 비교"}
                  </small>
                </span>
                <span className="journal-score">
                  {s.assessment
                    ? s.assessment.retryRecommended
                      ? "재녹음 권장"
                      : `${Math.round(s.assessment.pronunciation)}/100`
                    : "Self-review"}
                </span>
                <ChevronRight size={18} />
              </button>
              {expanded === s.id && (
                <div className="journal-details">
                  <p>
                    {s.reflection || "한 번 더 말하며 조금씩 익숙해져 보세요."}
                  </p>
                  {s.assessment && (
                    <p>
                      정확도 {s.assessment.accuracy} · 유창성{" "}
                      {s.assessment.fluency} · 완성도{" "}
                      {s.assessment.completeness}
                    </p>
                  )}
                  <span className="muted small">
                    개인정보 보호를 위해 녹음 파일은 기록에 저장하지 않아요.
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
