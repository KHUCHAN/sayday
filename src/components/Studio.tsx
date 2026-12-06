import { useLocale } from "../lib/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  Lightbulb,
  LockKeyhole,
  Mic,
  Play,
  RotateCcw,
  Save,
  Settings2,
  Sparkles,
  Square,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { sounds, type Lesson } from "../lib/content";
import type { Assessment, PracticeSession, Settings } from "../lib/types";
import { api } from "../lib/api";
import { cleanError, prepareClip, type Clip } from "../lib/audio";
import { ScoreGuide } from "./Guides";

interface Props {
  lesson: Lesson;
  settings: Settings;
  sessions: PracticeSession[];
  saveSession: (s: PracticeSession) => Promise<void>;
  back: () => void;
  setBusy: (v: boolean) => void;
  openSettings: () => void;
}
export function Studio({
  lesson,
  settings,
  sessions,
  saveSession,
  back,
  setBusy,
  openSettings,
}: Props) {
  const { t } = useLocale();
  const [index, setIndex] = useState(0);
  const [clip, setClip] = useState<Clip | null>(null);
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [assessing, setAssessing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [reflection, setReflection] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedWord, setSelectedWord] = useState<number | null>(null);
  const [needsReset, setNeedsReset] = useState(false);
  const [scoreGuide, setScoreGuide] = useState(false);
  const wordEnd = useRef<number | null>(null);
  const wordTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wordRun = useRef(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const attachPlayer = useCallback((player: HTMLAudioElement | null) => {
    if (!player) {
      wordRun.current += 1;
      if (wordTimer.current) clearTimeout(wordTimer.current);
      audio.current?.pause();
    }
    audio.current = player;
  }, []);
  const liveClip = useRef<Clip | null>(null);
  const mounted = useRef(true);
  const sessionId = useRef(crypto.randomUUID());
  const createdAt = useRef(new Date().toISOString());
  const recordStarted = useRef(0);
  const sentence = lesson.sentences[index];
  const sound = sounds.find((s) => s.id === lesson.soundId)!;
  const locked = recording || processing || assessing || saving;
  useEffect(() => {
    setBusy(locked);
    return () => setBusy(false);
  }, [locked, setBusy]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
      if (liveClip.current) URL.revokeObjectURL(liveClip.current.url);
      void api.stopSpeaking();
    };
  }, []);
  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => {
      const elapsed = (Date.now() - recordStarted.current) / 1000;
      setSeconds(elapsed);
      if (elapsed >= 28) recorder.current?.stop();
    }, 100);
    return () => clearInterval(timer);
  }, [recording]);
  useEffect(() => {
    if (!recording) return;
    function keyboard(e: KeyboardEvent) {
      if (
        e.code === "Space" &&
        !["INPUT", "TEXTAREA", "BUTTON"].includes(
          (e.target as HTMLElement).tagName,
        )
      ) {
        e.preventDefault();
        recorder.current?.stop();
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [recording]);
  function clearClip() {
    if (liveClip.current) URL.revokeObjectURL(liveClip.current.url);
    liveClip.current = null;
    setClip(null);
    setAssessment(null);
    setSelectedWord(null);
    setSaved(false);
    setReflection("");
    setNeedsReset(false);
    setError("");
    sessionId.current = crypto.randomUUID();
    createdAt.current = new Date().toISOString();
  }
  async function loadClip(blob: Blob) {
    setProcessing(true);
    setError("");
    try {
      const result = await prepareClip(blob);
      if (!mounted.current) {
        URL.revokeObjectURL(result.url);
        return;
      }
      if (liveClip.current) URL.revokeObjectURL(liveClip.current.url);
      liveClip.current = result;
      setClip(result);
      setAssessment(null);
      setSelectedWord(null);
      setSaved(false);
      setReflection("");
      sessionId.current = crypto.randomUUID();
      createdAt.current = new Date().toISOString();
    } catch (e) {
      if (mounted.current) setError(cleanError(e));
    } finally {
      if (mounted.current) setProcessing(false);
    }
  }
  async function record() {
    setError("");
    setDenied(false);
    await api.stopSpeaking();
    setPlaying(false);
    setProcessing(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw new Error(
          "마이크 녹음을 지원하지 않는 환경이에요. 음성 파일을 가져와 주세요.",
        );
      const media = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      if (!mounted.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
      ].find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(media, mimeType ? { mimeType } : {});
      recorder.current = rec;
      const chunks: Blob[] = [];
      rec.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      rec.onerror = () => {
        media.getTracks().forEach((t) => t.stop());
        if (mounted.current) {
          setRecording(false);
          setError(
            "녹음을 완료하지 못했어요. 파일 가져오기로 연습할 수 있어요.",
          );
        }
      };
      rec.onstop = () => {
        media.getTracks().forEach((t) => t.stop());
        stream.current = null;
        if (mounted.current) {
          setRecording(false);
          void loadClip(new Blob(chunks, { type: rec.mimeType }));
        }
      };
      rec.start(200);
      recordStarted.current = Date.now();
      setSeconds(0);
      setRecording(true);
    } catch (e) {
      stream.current?.getTracks().forEach((t) => t.stop());
      const name = (e as DOMException).name;
      if (name === "NotAllowedError" || name === "SecurityError") {
        setDenied(true);
        setError(
          "마이크 권한이 꺼져 있어요. 설정에서 허용하거나, 녹음한 음성 파일을 가져와 주세요.",
        );
      } else if (name === "NotFoundError")
        setError(
          "연결된 마이크가 없어요. 마이크를 연결하거나 음성 파일을 가져와 주세요.",
        );
      else setError(cleanError(e));
    } finally {
      if (mounted.current) setProcessing(false);
    }
  }
  async function listen(slow = false) {
    setError("");
    setPlaying(true);
    audio.current?.pause();
    try {
      await api.speak(sentence.text, slow ? 0.62 : settings.rate);
    } catch (e) {
      setError(cleanError(e));
    } finally {
      if (mounted.current) setPlaying(false);
    }
  }
  async function assess() {
    if (!clip) return;
    setAssessing(true);
    setError("");
    audio.current?.pause();
    await api.stopSpeaking();
    try {
      const result = await api.assess({
        audio: Array.from(clip.wav),
        text: sentence.text,
      });
      if (mounted.current) {
        setAssessment(result);
        setSelectedWord(null);
      }
    } catch (e) {
      if (mounted.current) setError(cleanError(e));
    } finally {
      if (mounted.current) setAssessing(false);
    }
  }
  async function save() {
    if (!clip || saved || saving) return;
    setSaving(true);
    setError("");
    try {
      await saveSession({
        id: sessionId.current,
        lessonId: lesson.id,
        text: sentence.text,
        duration: clip.duration,
        createdAt: createdAt.current,
        mode: assessment ? assessment.provider : "self",
        assessment: assessment ?? undefined,
        reflection,
      });
      setSaved(true);
    } catch (e) {
      setError(cleanError(e));
    } finally {
      setSaving(false);
    }
  }
  function move(next: number) {
    if (locked) return;
    if (clip && !saved && !needsReset) {
      setNeedsReset(true);
      return;
    }
    void api.stopSpeaking();
    audio.current?.pause();
    clearClip();
    setIndex(next);
  }
  const previous = [...sessions]
    .reverse()
    .find((s) => s.text === sentence.text && s.assessment);
  const detail = selectedWord === null ? null : assessment?.words[selectedWord];
  async function replayWord() {
    if (!detail || !audio.current || detail.duration <= 0) return;
    const player = audio.current;
    const currentClip = liveClip.current;
    const run = ++wordRun.current;
    if (wordTimer.current) clearTimeout(wordTimer.current);
    player.pause();
    await api.stopSpeaking();
    if (
      !mounted.current ||
      audio.current !== player ||
      liveClip.current !== currentClip ||
      run !== wordRun.current
    )
      return;
    setPlaying(false);
    audio.current.currentTime = detail.offset;
    wordEnd.current = detail.offset + detail.duration;
    try {
      await player.play();
      if (run !== wordRun.current || !mounted.current) return;
      wordTimer.current = setTimeout(
        () => {
          if (run === wordRun.current) player.pause();
        },
        Math.max(
          0,
          ((detail.offset + detail.duration - player.currentTime) /
            player.playbackRate) *
            1000,
        ),
      );
    } catch (e) {
      setError(cleanError(e));
    }
  }
  return (
    <>
      <div className="studio-breadcrumb">
        <button onClick={back} disabled={locked}>
          <ArrowLeft size={16} /> Practice
        </button>
        <span>/</span>
        <span>{lesson.title}</span>
      </div>
      <div className="page-heading studio-heading">
        <div>
          <h1>
            One sentence at a time<span className="text-sun">.</span>
          </h1>
        </div>
        <div className="sentence-pager">
          <button
            className="icon-button"
            aria-label={t("이전 문장")}
            disabled={index === 0 || locked}
            onClick={() => move(index - 1)}
          >
            <ChevronLeft size={18} />
          </button>
          <span>
            <strong>{index + 1}</strong> / {lesson.sentences.length}
          </span>
          <button
            className="icon-button"
            aria-label={t("다음 문장")}
            disabled={index >= lesson.sentences.length - 1 || locked}
            onClick={() => move(index + 1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      {needsReset && (
        <div className="notice reset-notice" role="alert">
          {t(
            "현재 녹음을 저장하지 않았어요. 기록이 필요하면 먼저 저장해 주세요.",
          )}
          <button
            className="text-button"
            onClick={() => {
              clearClip();
            }}
          >
            {t("녹음 지우고 계속")}
          </button>
          <button
            className="icon-button"
            aria-label={t("안내 닫기")}
            onClick={() => setNeedsReset(false)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div className="studio-grid">
        <section className="studio-main">
          <ol className="studio-steps" aria-label={t("연습 단계")}>
            {[
              { label: "Listen", korean: "귀로 익히기" },
              { label: "Speak", korean: "내 목소리로" },
              { label: "Reflect", korean: "한 번 더 듣기" },
            ].map((step, i) => (
              <li
                key={step.label}
                className={
                  (clip ? i === 2 : recording ? i === 1 : i === 0)
                    ? "current"
                    : ""
                }
              >
                <span>{i + 1}</span>
                <strong>{step.label}</strong>
                <small>{t(step.korean)}</small>
                {i < 2 && <ChevronRight size={14} />}
              </li>
            ))}
          </ol>
          <div className="recording-card">
            <div className="reference-label">
              <span className={`pill ${lesson.color}`}>{lesson.category}</span>
            </div>
            <h2 lang="en">{sentence.text}</h2>
            {settings.showKorean && (
              <p className="translation" lang="ko">
                {sentence.korean}
              </p>
            )}
            <div className="listen-controls">
              <button
                disabled={locked || playing}
                onClick={() => void listen()}
              >
                <Volume2 size={18} />
                {playing ? t("듣는 중…") : t("예문 듣기")}
              </button>
              <button
                disabled={locked || playing}
                onClick={() => void listen(true)}
              >
                <span className="slow-icon">½</span>
                {t("천천히 듣기")}
              </button>
              {playing && (
                <button
                  onClick={() => {
                    void api.stopSpeaking();
                    setPlaying(false);
                  }}
                >
                  <Square size={14} />
                  {t("멈추기")}
                </button>
              )}
            </div>
            <div
              className={`waveform ${recording ? "is-recording" : ""} ${clip ? "has-clip" : ""}`}
              aria-hidden="true"
            >
              {Array.from({ length: 80 }, (_, i) => (
                <span
                  key={i}
                  style={{
                    height: `${clip ? 4 + clip.peaks[i] * 46 : 3 + (Math.sin(i * 1.87) * Math.cos(i * 0.23) + 1) * 9}px`,
                    animationDelay: `${i * -0.07}s`,
                  }}
                />
              ))}
            </div>
            {recording ? (
              <div className="record-active">
                <span className="record-time">
                  <span />
                  {seconds.toFixed(1)} <small>/ 28s</small>
                </span>
                <button
                  className="button record stop"
                  onClick={() => recorder.current?.stop()}
                >
                  <Square size={16} fill="currentColor" />
                  {t("녹음 마치기")}
                </button>
                <p>{t("Space 키로 마칠 수 있어요.")}</p>
              </div>
            ) : clip ? (
              <div className="clip-player">
                <div className="clip-player-label">
                  <span>
                    <Check size={16} />
                    {t("내 녹음")}
                  </span>
                  <span>{clip.duration.toFixed(1)} sec</span>
                </div>
                <audio
                  ref={attachPlayer}
                  src={clip.url}
                  controls
                  aria-label={t("내 녹음 재생")}
                  onPlay={() => {
                    void api.stopSpeaking();
                    setPlaying(false);
                  }}
                  onPause={() => {
                    wordEnd.current = null;
                    if (wordTimer.current) clearTimeout(wordTimer.current);
                  }}
                  onTimeUpdate={() => {
                    if (
                      audio.current &&
                      wordEnd.current !== null &&
                      audio.current.currentTime >= wordEnd.current
                    ) {
                      audio.current.pause();
                      wordEnd.current = null;
                    }
                  }}
                />
                <button
                  className="text-button"
                  disabled={locked}
                  onClick={clearClip}
                >
                  <RotateCcw size={14} />
                  {t("다시 녹음하기")}
                </button>
              </div>
            ) : (
              <div className="record-idle">
                <button
                  className="button record"
                  disabled={processing || playing}
                  onClick={() => void record()}
                >
                  <Mic size={20} />
                  {processing
                    ? t("음성을 준비하고 있어요…")
                    : t("녹음 시작하기")}
                </button>
                <p>{t("최대 28초")}</p>
              </div>
            )}
            <input
              ref={input}
              type="file"
              accept="audio/*,.wav,.mp3,.m4a,.webm"
              hidden
              tabIndex={-1}
              aria-label={t("음성 파일 가져오기")}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void loadClip(file);
                event.target.value = "";
              }}
            />
            {!recording && (
              <button
                className="import-button"
                disabled={locked}
                onClick={() => input.current?.click()}
              >
                <Upload size={15} />
                {t("음성 파일 가져오기 ")}
                <span>{t("WAV · MP3 · M4A / 30초 이내")}</span>
              </button>
            )}
            {error && (
              <div className="error-message" role="alert">
                {t(error)}
                {denied && (
                  <button
                    className="text-button"
                    onClick={() => void api.openMicrophoneSettings()}
                  >
                    {t("마이크 설정 열기 ")}
                    <Settings2 size={14} />
                  </button>
                )}
              </div>
            )}
          </div>
          {clip && (
            <section className="review-panel">
              <div className="section-heading">
                <div>
                  <h2>
                    {assessment
                      ? t("내 발음 살펴보기")
                      : t("먼저, 내 목소리를 들어보세요.")}
                  </h2>
                </div>
                <span className={`review-badge ${assessment ? "mint" : ""}`}>
                  {assessment ? t("무료 로컬 발음 평가") : "Self-review"}
                </span>
              </div>
              {assessment ? (
                <>
                  {assessment.retryRecommended && (
                    <div className="notice" role="status">
                      {t(
                        "음성 품질이 불안정해 문장 점수를 숨겼어요. 짧고 조용한 녹음으로 다시 시도해 주세요.",
                      )}
                    </div>
                  )}
                  <div className="assessment-scores">
                    {[
                      { label: t("발음 종합"), n: assessment.pronunciation },
                      { label: t("정확도"), n: assessment.accuracy },
                      { label: t("유창성"), n: assessment.fluency },
                      { label: t("완성도"), n: assessment.completeness },
                    ].map((metric) => (
                      <div key={metric.label}>
                        <strong>
                          {assessment.retryRecommended || metric.n === null
                            ? "—"
                            : Math.round(metric.n)}
                          <small>/100</small>
                        </strong>
                        <span>{metric.label}</span>
                      </div>
                    ))}
                  </div>
                  <div className="feedback-toolbar">
                    <p>
                      {t(
                        "색이 있는 단어를 눌러 다시 들어보세요. 확정 오류 표시는 아니에요.",
                      )}
                    </p>
                    <button
                      className="text-button"
                      aria-haspopup="dialog"
                      onClick={() => setScoreGuide(true)}
                    >
                      <Info size={16} />
                      {t("점수 안내")}
                    </button>
                  </div>
                  {previous && (
                    <p className="previous-score">
                      {t("이 문장의 이전 발음 점수:")}{" "}
                      {Math.round(previous.assessment!.pronunciation)}
                      {t(" · 이번:")} {Math.round(assessment.pronunciation)}
                    </p>
                  )}
                  <div
                    className="word-scores"
                    aria-label={t("단어별 발음 수용도")}
                  >
                    {assessment.words.map((word, i) => (
                      <button
                        key={`${word.word}-${i}`}
                        className={`${(word.accuracy !== null && word.accuracy < 60) || word.error !== "None" ? "needs-work" : "clear"} ${i === selectedWord ? "selected" : ""}`}
                        aria-pressed={i === selectedWord}
                        onClick={() => {
                          setSelectedWord(i);
                          wordRun.current += 1;
                          if (audio.current && word.duration > 0) {
                            audio.current.pause();
                            audio.current.currentTime = word.offset;
                          }
                        }}
                      >
                        <span>{word.word}</span>
                        <small>
                          {word.error === "Omission"
                            ? t("빠진 단어")
                            : word.error === "Insertion"
                              ? t("추가된 단어")
                              : word.accuracy === null
                                ? t("점수 없음")
                                : `${Math.round(word.accuracy)}%`}
                        </small>
                      </button>
                    ))}
                  </div>
                  {detail && (
                    <div className="phoneme-detail">
                      <strong>{detail.word}</strong>
                      <span>{t("모델 음소 표기 · 소리별 수용도 (%)")}</span>
                      <button
                        className="button secondary word-replay"
                        disabled={locked || detail.duration <= 0}
                        onClick={() => void replayWord()}
                      >
                        <Play size={15} />
                        {t("이 단어 듣기")}
                      </button>
                      <div>
                        {detail.phonemes.length ? (
                          detail.phonemes.map((phone, i) => (
                            <span key={i}>
                              <b>{phone.phoneme}</b>
                              {phone.accuracy === null
                                ? "—"
                                : `${Math.round(phone.accuracy)}%`}
                            </span>
                          ))
                        ) : (
                          <p>{t("이 단어의 음소 정보가 없어요.")}</p>
                        )}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <p className="review-copy">
                    {t("예문과 번갈아 들어보세요. ")}
                    <strong>{t(sound.cue)}</strong>{" "}
                    {t("오늘은 이 한 가지만 의식해도 충분해요.")}
                  </p>
                  <div className="cloud-action">
                    <button
                      className="button secondary"
                      disabled={locked}
                      onClick={() => void assess()}
                    >
                      <Sparkles size={17} />
                      {assessing
                        ? t("맥에서 발음을 분석하고 있어요…")
                        : t("무료 발음 평가하기")}
                    </button>
                  </div>
                </>
              )}
              <details className="reflection reflection-disclosure">
                <summary>
                  {t("메모 남기기 ")}
                  <span>{t("선택")}</span>
                </summary>
                <label htmlFor="reflection">
                  {t("오늘의 작은 발견 ")}
                  <span>{t("선택 사항")}</span>
                </label>
                <textarea
                  id="reflection"
                  value={reflection}
                  disabled={saved || locked}
                  maxLength={2000}
                  onChange={(e) => setReflection(e.target.value)}
                  placeholder={t(
                    "예: please의 L 소리를 조금 더 가볍게 말해봤어요.",
                  )}
                  rows={2}
                />
              </details>
              <div className="save-row">
                <span>
                  <LockKeyhole size={13} />
                  {t("녹음은 저장하지 않아요.")}
                </span>
                <button
                  className={`button ${saved ? "saved-button" : "primary"}`}
                  disabled={locked || saved}
                  onClick={() => void save()}
                >
                  {saved ? <Check size={17} /> : <Save size={17} />}
                  {saved
                    ? t("연습 저장 완료")
                    : saving
                      ? t("저장 중…")
                      : t("연습 저장하기")}
                </button>
              </div>
              {saved && (
                <div className="next-step">
                  {index < lesson.sentences.length - 1 ? (
                    <button
                      className="text-button"
                      onClick={() => move(index + 1)}
                    >
                      {t("좋아요, 다음 문장으로 ")}
                      <ArrowRight size={17} />
                    </button>
                  ) : (
                    <>
                      <span>
                        {t("오늘도 한 걸음 더 나아갔어요. 잘했어요! ✦")}
                      </span>
                      <button className="text-button" onClick={back}>
                        {t("다른 상황도 연습하기 ")}
                        <ArrowRight size={17} />
                      </button>
                    </>
                  )}
                </div>
              )}
            </section>
          )}
        </section>
        <aside className="coaching-panel">
          <div className="coach-heading">
            <Lightbulb size={22} />
            <span>{t("발음 팁")}</span>
          </div>
          <div className={`coach-symbol ${sound.color}`}>
            {sound.symbol}
            <span>✦</span>
          </div>
          <h2>{sound.title}</h2>
          <p>{t(sound.instruction)}</p>
          <div className="coach-focus">
            <span>{t("이번 문장에서는")}</span>
            <p>{t(sentence.focus)}</p>
          </div>
        </aside>
      </div>
      <ScoreGuide open={scoreGuide} onClose={() => setScoreGuide(false)} />
    </>
  );
}
