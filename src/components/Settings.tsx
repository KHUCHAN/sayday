import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  Cloud,
  Download,
  KeyRound,
  LockKeyhole,
  Save,
  ShieldCheck,
  Trash2,
  Volume2,
} from "lucide-react";
import type { Settings } from "../lib/types";
import { api, isDesktop } from "../lib/api";
import { cleanError } from "../lib/audio";
import { validEndpoint } from "../lib/schema";
export function SettingsPage({
  settings,
  onSave,
  onDelete,
}: {
  settings: Settings;
  onSave: (s: Settings) => void;
  onDelete: () => void;
}) {
  const [goal, setGoal] = useState(settings.dailyGoal);
  const [korean, setKorean] = useState(settings.showKorean);
  const [rate, setRate] = useState(settings.rate);
  const [endpoint, setEndpoint] = useState(settings.endpoint);
  const [key, setKey] = useState("");
  const [consent, setConsent] = useState(settings.cloudConsent);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (consent && (!validEndpoint(endpoint) || !(settings.hasKey || key))) {
      setError(
        "모델 피드백을 켜려면 올바른 엔드포인트와 Speech 키가 필요해요.",
      );
      return;
    }
    setBusy(true);
    try {
      const result = await api.saveSettings({
        dailyGoal: goal,
        showKorean: korean,
        rate,
        endpoint: endpoint.trim(),
        cloudConsent: consent,
        ...(key.trim() ? { apiKey: key.trim() } : {}),
      });
      setKey("");
      onSave(result);
      setMessage("설정을 저장했어요. 다음 연습부터 적용돼요.");
    } catch (e) {
      setError(cleanError(e));
    } finally {
      setBusy(false);
    }
  }
  async function disconnect() {
    setBusy(true);
    setError("");
    try {
      const result = await api.saveSettings({
        apiKey: "",
        cloudConsent: false,
        endpoint: "",
      });
      setEndpoint("");
      setKey("");
      setConsent(false);
      onSave(result);
      setMessage("Speech 키를 지우고 클라우드 전송을 껐어요.");
    } catch (e) {
      setError(cleanError(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    setError("");
    try {
      await api.deleteSessions();
      onDelete();
      setConfirmDelete(false);
      setMessage("모든 연습 기록을 삭제했어요.");
    } catch (e) {
      setError(cleanError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="kicker">YOUR SPACE, YOUR PACE</span>
          <h1>
            Make it feel like you<span className="text-sun">.</span>
          </h1>
          <p>작은 목표부터 음성 피드백까지, 나에게 맞게.</p>
        </div>
        <span className="language-pill">
          <ShieldCheck size={15} /> Local-first
        </span>
      </div>
      <form className="settings-form" onSubmit={(e) => void save(e)}>
        <section className="settings-section">
          <div className="settings-section-title">
            <span className="settings-number">01</span>
            <div>
              <h2>A rhythm that works for you.</h2>
              <p>부담 없이 돌아올 수 있는 연습 습관을 만들어요.</p>
            </div>
          </div>
          <div className="setting-row">
            <div>
              <label htmlFor="daily-goal">하루 연습 목표</label>
              <p>짧게라도 매일, 한 문장씩.</p>
            </div>
            <select
              id="daily-goal"
              value={goal}
              onChange={(e) => setGoal(Number(e.target.value))}
            >
              {[1, 2, 3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n}문장 / 하루
                </option>
              ))}
            </select>
          </div>
          <div className="setting-row">
            <div>
              <label htmlFor="show-korean">한국어 뜻과 설명</label>
              <p>예문 아래에 한국어 뜻을 함께 표시해요.</p>
            </div>
            <label className="switch">
              <input
                id="show-korean"
                type="checkbox"
                checked={korean}
                onChange={(e) => setKorean(e.target.checked)}
              />
              <span />
            </label>
          </div>
          <div className="setting-row">
            <div>
              <label htmlFor="speech-rate">예문 말하기 속도</label>
              <p>내게 편안한 속도로 먼저 들어보세요.</p>
            </div>
            <div className="speed-setting">
              <input
                type="range"
                id="speech-rate"
                min="0.5"
                max="1.2"
                step="0.05"
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
              />
              <output htmlFor="speech-rate">{rate.toFixed(2)}×</output>
              <button
                className="icon-button"
                type="button"
                aria-label="설정한 속도로 들어보기"
                onClick={() => {
                  void api
                    .speak("A little practice, every day.", rate)
                    .catch((e) => setError(cleanError(e)));
                }}
              >
                <Volume2 size={19} />
              </button>
            </div>
          </div>
        </section>
        <section className="settings-section">
          <div className="settings-section-title">
            <span className="settings-number mint">02</span>
            <div>
              <h2>A little more feedback.</h2>
              <p>
                Azure Speech를 연결하면 단어·음소별 발음 평가를 받을 수 있어요.
              </p>
            </div>
          </div>
          <div className="provider-intro">
            <span className="provider-logo">
              <AudioLogo />
            </span>
            <div>
              <strong>Azure Pronunciation Assessment</strong>
              <span>American English · 발음 정확도, 유창성, 완성도</span>
            </div>
            <span
              className={`provider-status ${settings.hasKey ? "connected" : ""}`}
            >
              {settings.hasKey ? "키 저장됨" : "연결 전"}
            </span>
          </div>
          <div className="cloud-explainer">
            <LockKeyhole size={19} />
            <p>
              연결 없이도 예문 듣기·녹음·직접 비교가 가능해요. 연결 후에도{" "}
              <strong>‘모델 피드백 받기’를 누를 때만</strong> 해당 음성과 문장을
              Microsoft Azure로 전송해요. Azure 사용 요금이 발생할 수 있어요.
            </p>
          </div>
          <div className="credential-fields">
            <div className="field">
              <label htmlFor="speech-endpoint">Azure Speech 엔드포인트</label>
              <input
                id="speech-endpoint"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                maxLength={160}
                placeholder="https://your-resource.cognitiveservices.azure.com"
                disabled={!isDesktop}
                type="url"
                autoComplete="off"
                spellCheck={false}
              />
              <span>
                Azure 포털 → Speech 리소스 → Keys and Endpoint의 리소스 주소
              </span>
            </div>
            <div className="field">
              <label htmlFor="speech-key">
                Speech API 키{" "}
                {settings.hasKey && (
                  <span className="key-saved">
                    <Check size={12} />
                    저장된 키 유지
                  </span>
                )}
              </label>
              <input
                id="speech-key"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                maxLength={256}
                placeholder={
                  settings.hasKey
                    ? "변경할 때만 새 키를 입력해 주세요"
                    : "키는 macOS 키체인으로 암호화해요"
                }
                type="password"
                disabled={!isDesktop}
                autoComplete="off"
                spellCheck={false}
              />
              <span>
                키는 화면에 다시 표시하거나, 기록 내보내기에 포함하지 않아요.
              </span>
            </div>
          </div>
          <label className="consent-checkbox">
            <input
              type="checkbox"
              checked={consent}
              disabled={!isDesktop}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              모델 피드백을 요청할 때 음성과 연습 문장을 Azure에 전송하는 데
              동의해요.
            </span>
          </label>
          {settings.hasKey && (
            <button
              type="button"
              className="text-button danger-text"
              disabled={busy}
              onClick={() => void disconnect()}
            >
              <KeyRound size={15} />키 삭제하고 연결 해제
            </button>
          )}
          <p className="model-note">
            모델 평가는 연습용 참고 지표예요. 자유 대화, 문법 평가, 억양 점수는
            이 버전에 포함하지 않아요. Microsoft의 음성 서비스 데이터 처리
            정책이 적용돼요.
          </p>
        </section>
        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}
        {message && (
          <div className="success-message" role="status">
            <Check size={17} />
            {message}
          </div>
        )}
        <div className="settings-save">
          <span>
            <LockKeyhole size={14} />
            설정과 연습 기록은 내 맥에 저장돼요.
          </span>
          <button className="button primary" disabled={busy}>
            <Save size={17} />
            {busy ? "저장 중…" : "설정 저장하기"}
          </button>
        </div>
      </form>
      <section className="settings-section data-section">
        <div className="settings-section-title">
          <span className="settings-number peach">03</span>
          <div>
            <h2>Your practice belongs to you.</h2>
            <p>
              최대 1,000개의 최근 기록을 저장해요. 음성 파일은 남기지 않아요.
            </p>
          </div>
        </div>
        <div className="data-actions">
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => {
              void api
                .exportSessions()
                .then((done) => {
                  if (done) setMessage("연습 기록을 내보냈어요.");
                })
                .catch((e) => setError(cleanError(e)));
            }}
          >
            <Download size={16} />
            기록 내보내기
          </button>
          <button
            className="text-button danger-text"
            disabled={busy}
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={16} />
            모든 연습 기록 삭제
          </button>
        </div>
        {confirmDelete && (
          <div className="delete-confirm" role="alert">
            <p>
              저장한 문장·메모·점수를 모두 삭제해요. 삭제한 기록은 되돌릴 수
              없어요.
            </p>
            <button
              className="button danger"
              disabled={busy}
              onClick={() => void remove()}
            >
              기록 모두 삭제하기
            </button>
            <button
              className="button secondary"
              onClick={() => setConfirmDelete(false)}
            >
              취소
            </button>
          </div>
        )}
      </section>
      <div className="about-line">
        <span className="small-brand">sayday.</span>
        <span>Version 1.0.0 · Made for a little more confidence.</span>
      </div>
    </>
  );
}
function AudioLogo() {
  return (
    <span className="audio-logo" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
