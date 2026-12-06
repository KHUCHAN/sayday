import { useLocale } from "../lib/i18n";
import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  ArrowLeft,
  ArrowRight,
  Globe2,
  Info,
  LoaderCircle,
  Mic,
  Play,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { api, isDesktop } from "../lib/api";
import { accentNames, accentPrompt } from "../lib/accents";
import { AccentGuide } from "./Guides";
import { cleanError, prepareClip, type Clip } from "../lib/audio";
import type { AccentResult, L1AccentResult, Settings } from "../lib/types";
import { l1Models, l1Names, l1Specs, type L1ModelId } from "../lib/l1-accents";

export function AccentExplorer({
  settings,
  setBusy,
}: {
  settings: Settings;
  setBusy: (busy: boolean) => void;
}) {
  const { t } = useLocale();
  const [clip, setClip] = useState<Clip | null>(null);
  const [source, setSource] = useState("");
  const [result, setResult] = useState<AccentResult | null>(null);
  const [l1Model, setL1Model] = useState<L1ModelId>("wav2vec2");
  const [l1Result, setL1Result] = useState<L1AccentResult | null>(null);
  const [l1Error, setL1Error] = useState("");
  const [l1Analysing, setL1Analysing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [analysing, setAnalysing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [comparison, setComparison] = useState(false);
  const [guide, setGuide] = useState(false);
  const mainHeading = useRef<HTMLHeadingElement>(null);
  const comparisonHeading = useRef<HTMLHeadingElement>(null);
  const comparisonAudio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    (comparison ? comparisonHeading : mainHeading).current?.focus({
      preventScroll: true,
    });
    document.getElementById("main-content")?.scrollTo(0, 0);
  }, [comparison]);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);
  const mounted = useRef(true);
  const currentClip = useRef<Clip | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const started = useRef(0);
  const audio = useRef<HTMLAudioElement>(null);
  const locked = recording || processing || analysing || l1Analysing;
  useEffect(() => {
    setBusy(locked);
    return () => setBusy(false);
  }, [locked, setBusy]);
  useEffect(() => {
    const player = audio.current;
    return () => player?.pause();
  }, [clip, recording]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream.current?.getTracks().forEach((track) => track.stop());
      if (currentClip.current) URL.revokeObjectURL(currentClip.current.url);
      void api.stopSpeaking();
    };
  }, []);
  useEffect(() => {
    if (!recording) return;
    const interval = setInterval(() => {
      const elapsed = (Date.now() - started.current) / 1000;
      setSeconds(Math.min(30, elapsed));
      if (elapsed >= 29.2 && recorder.current?.state === "recording")
        recorder.current.stop();
    }, 200);
    return () => clearInterval(interval);
  }, [recording]);
  async function loadClip(blob: Blob, name?: string) {
    setProcessing(true);
    setError("");
    setResult(null);
    setL1Result(null);
    setL1Error("");
    try {
      const next = await prepareClip(blob);
      if (next.duration < 10) {
        URL.revokeObjectURL(next.url);
        throw new Error(
          "악센트 탐색에는 10~30초 길이의 영어 음성이 필요해요. 조금 더 길게 말해 주세요.",
        );
      }
      if (!mounted.current) {
        URL.revokeObjectURL(next.url);
        return;
      }
      if (currentClip.current) URL.revokeObjectURL(currentClip.current.url);
      currentClip.current = next;
      setClip(next);
      setSource(name ?? "");
      setResult(null);
    } catch (e) {
      if (mounted.current) setError(cleanError(e));
    } finally {
      if (mounted.current) setProcessing(false);
    }
  }
  async function record() {
    if (locked) return;
    setError("");
    setL1Result(null);
    setL1Error("");
    setDenied(false);
    setProcessing(true);
    audio.current?.pause();
    try {
      await api.stopSpeaking();
      setSpeaking(false);
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw new Error(
          "이 환경에서는 마이크를 사용할 수 없어요. 영어 음성 파일을 가져와 주세요.",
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
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const rec = new MediaRecorder(media, mimeType ? { mimeType } : {});
      const chunks: Blob[] = [];
      recorder.current = rec;
      let failed = false;
      rec.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      rec.onstop = () => {
        media.getTracks().forEach((t) => t.stop());
        stream.current = null;
        if (mounted.current) {
          setRecording(false);
          if (!failed) void loadClip(new Blob(chunks, { type: rec.mimeType }));
        }
      };
      rec.onerror = () => {
        failed = true;
        media.getTracks().forEach((t) => t.stop());
        if (mounted.current) {
          setRecording(false);
          setError(
            "녹음을 완료하지 못했어요. 음성 파일을 가져와 다시 시도해 주세요.",
          );
        }
      };
      started.current = Date.now();
      setSeconds(0);
      setResult(null);
      rec.start(200);
      setRecording(true);
    } catch (e) {
      stream.current?.getTracks().forEach((t) => t.stop());
      if (mounted.current) {
        const name = (e as DOMException).name;
        if (name === "NotAllowedError" || name === "SecurityError") {
          setDenied(true);
          setError(
            "마이크 권한이 꺼져 있어요. 설정에서 허용하거나 영어 음성 파일을 가져와 주세요.",
          );
        } else if (name === "NotFoundError")
          setError("연결된 마이크가 없어요. 음성 파일을 가져올 수도 있어요.");
        else setError(cleanError(e));
      }
    } finally {
      if (mounted.current) setProcessing(false);
    }
  }
  async function analyse() {
    if (!clip || locked) return;
    setAnalysing(true);
    setError("");
    setResult(null);
    audio.current?.pause();
    try {
      await api.stopSpeaking();
      setSpeaking(false);
      const next = await api.detectAccent({ audio: Array.from(clip.wav) });
      if (mounted.current) setResult(next);
    } catch (e) {
      if (mounted.current) setError(cleanError(e));
    } finally {
      if (mounted.current) setAnalysing(false);
    }
  }
  async function analyseL1() {
    if (!clip || locked) return;
    setL1Analysing(true);
    setL1Error("");
    setL1Result(null);
    audio.current?.pause();
    try {
      await api.stopSpeaking();
      setSpeaking(false);
      const next = await api.detectL1Accent({
        audio: Array.from(clip.wav),
        model: l1Model,
      });
      if (mounted.current) setL1Result(next);
    } catch (e) {
      if (mounted.current) setL1Error(cleanError(e));
    } finally {
      if (mounted.current) setL1Analysing(false);
    }
  }
  async function listen() {
    setSpeaking(true);
    setError("");
    audio.current?.pause();
    try {
      await api.speak(accentPrompt, settings.rate);
    } catch (e) {
      if (mounted.current) setError(cleanError(e));
    } finally {
      if (mounted.current) setSpeaking(false);
    }
  }
  function switchView(next: boolean) {
    if (locked) return;
    void api.stopSpeaking();
    setSpeaking(false);
    audio.current?.pause();
    comparisonAudio.current?.pause();
    setComparison(next);
  }
  return (
    <section className="accent-page">
      <div hidden={comparison}>
        <div className="page-heading accent-heading">
          <div>
            <span className="kicker">
              <Globe2 size={16} /> ACCENT EXPLORER
            </span>
            <h1 lang="en" ref={mainHeading} tabIndex={-1}>
              Where does your
              <br />
              <em>English lean?</em>
            </h1>
            <p>{t("내 영어와 가까운 악센트 계열을 찾아보세요.")}</p>
          </div>
          <span className="accent-stamp" aria-hidden="true">
            <Globe2 size={68} strokeWidth={1.1} />
          </span>
        </div>
        <p className="accent-intro">
          {t("국적이 아닌, 가까운 소리 계열을 살펴봐요.")}
        </p>
        <div className="accent-layout">
          <div className="accent-input">
            <div className="accent-step">
              <span>01</span>
              <h2>{t("평소처럼 이야기해 주세요.")}</h2>
              <small>{t("10–30초 · 영어")}</small>
            </div>
            <details className="accent-reading" open>
              <summary>{t("읽을 문장이 필요하다면")}</summary>
              <p lang="en">{accentPrompt}</p>
              <button
                className="button ghost"
                disabled={locked || speaking}
                onClick={() => void listen()}
              >
                <Play size={15} />
                {speaking ? t("예문을 듣고 있어요…") : t("미국식 예문 듣기")}
              </button>
            </details>
            <div
              className={`accent-recorder ${recording ? "is-recording" : ""}`}
            >
              {recording ? (
                <div className="accent-record-status" role="status">
                  <span className="record-dot" />
                  <strong>
                    {Math.floor(seconds)}
                    {t("초")}
                  </strong>
                  <span>
                    {seconds < 10
                      ? t("10초 이상 편하게 말해 주세요.")
                      : t("좋아요. 원하는 때에 마쳐 주세요.")}
                  </span>
                </div>
              ) : (
                <div className="accent-clip-status">
                  <AudioLines size={26} />
                  <div>
                    <strong>
                      {clip
                        ? source || t("방금 녹음한 영어")
                        : t("평소의 목소리가 가장 좋아요.")}
                    </strong>
                    <span>
                      {clip
                        ? t("{seconds}초 · 분석할 준비가 됐어요", {
                            seconds: clip.duration.toFixed(1),
                          })
                        : t("조용한 곳에서 10초 이상 또렷하게 말해 주세요.")}
                    </span>
                  </div>
                </div>
              )}
              {clip && !recording && (
                <>
                  <div className="accent-wave" aria-hidden="true">
                    {clip.peaks.map((peak, i) => (
                      <i
                        key={i}
                        style={{ height: `${Math.max(8, peak * 100)}%` }}
                      />
                    ))}
                  </div>
                  <audio
                    ref={audio}
                    controls
                    src={clip.url}
                    aria-label={t("악센트 녹음 재생")}
                  />
                </>
              )}
              <div className="accent-record-actions">
                {recording ? (
                  <button
                    className="button primary"
                    onClick={() => recorder.current?.stop()}
                  >
                    <Square size={16} />
                    {t("녹음 마치기")}
                  </button>
                ) : (
                  <button
                    className="button primary"
                    disabled={locked}
                    onClick={() => void record()}
                  >
                    <Mic size={17} />
                    {clip ? t("다시 녹음하기") : t("영어 녹음하기")}
                  </button>
                )}
                <label
                  className={`button ghost accent-import ${locked ? "disabled" : ""}`}
                >
                  <Upload size={16} />
                  {t("파일 가져오기")}
                  <input
                    type="file"
                    accept="audio/*,.wav,.mp3,.m4a,.flac"
                    aria-label={t("악센트 음성 파일 가져오기")}
                    disabled={locked}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void loadClip(file, file.name);
                    }}
                  />
                </label>
                {clip && (
                  <button
                    className="icon-button"
                    disabled={locked}
                    aria-label={t("악센트 녹음 지우기")}
                    onClick={() => {
                      URL.revokeObjectURL(clip.url);
                      currentClip.current = null;
                      setClip(null);
                      setResult(null);
                      setL1Result(null);
                      setL1Error("");
                      setError("");
                    }}
                  >
                    <Trash2 size={17} />
                  </button>
                )}
              </div>
            </div>
            {error && (
              <div className="accent-error" role="alert">
                <Info size={18} />
                <span>
                  {t(error)}
                  {denied && (
                    <button
                      onClick={() =>
                        void api
                          .openMicrophoneSettings()
                          .catch((e) => setError(cleanError(e)))
                      }
                    >
                      {t("마이크 설정 열기")}
                    </button>
                  )}
                </span>
              </div>
            )}
            <button
              className="button primary accent-analyse"
              disabled={!clip || locked || !isDesktop}
              onClick={() => void analyse()}
            >
              {analysing || processing ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <Globe2 size={18} />
              )}
              {analysing
                ? t("가까운 소리를 찾고 있어요…")
                : processing
                  ? t("음성을 준비하고 있어요…")
                  : t("악센트 살펴보기")}
            </button>
            {!isDesktop && (
              <p className="accent-footnote">
                {t("무료 로컬 분석은 맥 앱에서 사용할 수 있어요.")}
              </p>
            )}
            <button
              className="text-button comparison-link"
              disabled={!clip || locked}
              onClick={() => switchView(true)}
            >
              {t("다른 모델과 비교 ")}
              <ArrowRight size={16} />
            </button>
          </div>
          <aside
            className="accent-output"
            aria-label={t("악센트 탐색 결과")}
            aria-live="polite"
            aria-busy={analysing}
          >
            <div className="accent-step">
              <span>02</span>
              <h2>{t("가까운 소리의 후보")}</h2>
              <button
                className="text-button result-guide-link"
                aria-haspopup="dialog"
                disabled={locked}
                onClick={() => setGuide(true)}
              >
                <Info size={15} />
                {t("결과 안내")}
              </button>
            </div>
            {result ? (
              <>
                <ol className="accent-candidates">
                  {result.candidates.map((candidate, i) => (
                    <li
                      key={candidate.label}
                      className={i === 0 ? "first" : ""}
                    >
                      <span className="accent-rank">0{i + 1}</span>
                      <div>
                        <small>
                          {i === 0
                            ? t("가장 가까운 후보")
                            : t("함께 살펴볼 후보")}
                        </small>
                        <h3>{t(accentNames[candidate.label])}</h3>
                      </div>
                      {i === 0 && <Globe2 size={28} strokeWidth={1.3} />}
                    </li>
                  ))}
                </ol>
                <p
                  className={`accent-consistency ${result.segmentCheck === "varied" ? "varied" : ""}`}
                >
                  <Info size={16} />
                  {result.segmentCheck === "consistent"
                    ? t("앞뒤 구간도 같은 후보로 나왔어요.")
                    : result.segmentCheck === "varied"
                      ? t(
                          "구간에 따라 후보가 달라요. 다른 녹음과도 비교해 보세요.",
                        )
                      : result.segmentCheck === "insufficient"
                        ? t(
                            "일부 구간의 소리가 부족해 잘 들리는 구간의 후보만 보여드려요.",
                          )
                        : t("15초를 넘기면 앞뒤 15초 구간도 비교해요.")}
                </p>
                <p className="accent-meaning">
                  {t(
                    "소리 계열의 후보예요. 국적이나 발음 완성도를 뜻하지 않아요.",
                  )}
                </p>
              </>
            ) : (
              <div className="accent-empty">
                <Globe2 size={60} strokeWidth={1} />
                <h3>
                  {analysing
                    ? t("목소리에 귀 기울이는 중…")
                    : t("분석 결과가 여기에 보여요.")}
                </h3>
                <p>
                  {analysing
                    ? t("맥에서 음성을 분석하고 있어요.")
                    : t("영어를 녹음하거나 파일을 가져오세요.")}
                </p>
              </div>
            )}
            <p className="accent-footnote">
              {t("Voxlect Small · 기기 안에서 분석")}
            </p>
          </aside>
        </div>
      </div>
      <section
        className="l1-explorer comparison-page"
        hidden={!comparison}
        aria-labelledby="l1-heading"
      >
        <button
          className="text-button comparison-back"
          disabled={locked}
          onClick={() => switchView(false)}
        >
          <ArrowLeft size={16} />
          {t("악센트 탐색으로 돌아가기")}
        </button>
        <div className="l1-intro">
          <span className="pill yellow">{t("실험 기능")}</span>
          <h1 id="l1-heading" ref={comparisonHeading} tabIndex={-1}>
            {t("모어 영향 비교")}
          </h1>
          <p>
            {t(
              "같은 녹음, 두 가지 모델. 국적·모국어를 확정하는 검사는 아니에요.",
            )}
          </p>
        </div>
        {clip && (
          <div className="comparison-clip">
            <div>
              <AudioLines size={20} />
              <strong>{source || t("방금 녹음한 영어")}</strong>
              <span>
                {clip.duration.toFixed(1)}
                {t("초")}
              </span>
            </div>
            <audio
              ref={comparisonAudio}
              controls
              src={clip.url}
              aria-label={t("모델 비교 녹음 재생")}
              onPlay={() => {
                void api.stopSpeaking();
                setSpeaking(false);
                audio.current?.pause();
              }}
            />
          </div>
        )}
        <div className="l1-workspace">
          <div className="l1-controls">
            <label htmlFor="l1-model">{t("비교할 모델")}</label>
            <select
              id="l1-model"
              value={l1Model}
              disabled={locked}
              onChange={(e) => {
                setL1Model(e.target.value as L1ModelId);
                setL1Result(null);
                setL1Error("");
              }}
            >
              {l1Models.map((model) => (
                <option key={model} value={model}>
                  {t(l1Specs[model].name)}
                </option>
              ))}
            </select>
            <p className="l1-limit" id="l1-limit">
              <Info size={17} />
              {t(l1Specs[l1Model].limitation)}
            </p>
            <details className="comparison-validation">
              <summary>{t("검증 결과")}</summary>
              <p className="l1-validation">{t(l1Specs[l1Model].validation)}</p>
            </details>
            <button
              className="button secondary"
              disabled={!clip || locked || !isDesktop}
              aria-describedby="l1-limit"
              onClick={() => void analyseL1()}
            >
              {l1Analysing ? (
                <LoaderCircle size={17} className="spin" />
              ) : (
                <AudioLines size={17} />
              )}
              {l1Analysing
                ? t("모어의 소리를 비교하고 있어요…")
                : t("모어 영향 분석하기")}
            </button>
            {!clip && (
              <p className="accent-footnote">
                {t("악센트 탐색에서 먼저 음성을 준비해 주세요.")}
              </p>
            )}
            {l1Error && (
              <p className="accent-error" role="alert">
                {t(l1Error)}
              </p>
            )}
            <details className="accent-supported">
              <summary>{t("이 모델이 지원하는 계열")}</summary>
              <div>
                {l1Specs[l1Model].labels.map((label) => (
                  <span key={label}>{t(l1Names[label])}</span>
                ))}
              </div>
            </details>
          </div>
          <div
            className="l1-output"
            aria-label={t("모어 영향 탐색 결과")}
            aria-live="polite"
            aria-busy={l1Analysing}
          >
            {l1Result ? (
              <>
                <p className="l1-result-label">
                  {t("{model}의 후보 순서", {
                    model: t(l1Specs[l1Result.model].name),
                  })}
                </p>
                <ol className="l1-candidates">
                  {l1Result.candidates.map((candidate, i) => (
                    <li key={candidate.label}>
                      <span className="accent-rank">0{i + 1}</span>
                      <strong>{t(l1Names[candidate.label])}</strong>
                    </li>
                  ))}
                </ol>
                <p className="accent-meaning">
                  {t(
                    "모델마다 후보가 달라질 수 있어요. 국적 확률·발음 점수는 아니에요.",
                  )}
                </p>
              </>
            ) : (
              <div className="l1-empty">
                <AudioLines size={32} strokeWidth={1.2} />
                <h3>
                  {l1Analysing
                    ? t("분석 중이에요…")
                    : t("모델을 골라 비교해 보세요.")}
                </h3>
                <p>
                  {l1Analysing
                    ? t("맥에서 분석하고 있어요.")
                    : t("분류 성능이 제한적인 실험 모델이에요.")}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
      <AccentGuide open={guide} onClose={() => setGuide(false)} />
    </section>
  );
}
