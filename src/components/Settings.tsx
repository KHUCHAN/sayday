import { useLocale } from "../lib/i18n";
import { useState } from "react";
import {
  Check,
  Download,
  LockKeyhole,
  Save,
  ShieldCheck,
  Trash2,
  Volume2,
} from "lucide-react";
import type { Settings } from "../lib/types";
import { api, isDesktop } from "../lib/api";
import { cleanError } from "../lib/audio";
import { Dialog } from "./Dialog";
export function SettingsPage({
  settings,
  onSave,
  onDelete,
  onLanguageChange,
  languageSaving,
}: {
  settings: Settings;
  onSave: (s: Settings) => void;
  onDelete: () => void;
  onLanguageChange: (language: Settings["uiLanguage"]) => Promise<void>;
  languageSaving: boolean;
}) {
  const { t, language } = useLocale();
  const [goal, setGoal] = useState(settings.dailyGoal);
  const [korean, setKorean] = useState(settings.showKorean);
  const [rate, setRate] = useState(settings.rate);
  const [voice, setVoice] = useState(settings.voice);
  const [previewing, setPreviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const result = await api.saveSettings({
        dailyGoal: goal,
        showKorean: korean,
        rate,
        voice,
      });
      onSave(result);
      setMessage("설정을 저장했어요. 다음 연습부터 적용돼요.");
    } catch (e) {
      setError(cleanError(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    setDeleteError("");
    try {
      await api.deleteSessions();
      onDelete();
      setConfirmDelete(false);
      setMessage("모든 연습 기록을 삭제했어요.");
    } catch (e) {
      setDeleteError(cleanError(e));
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
          <p>{t("작은 목표부터 음성 피드백까지, 나에게 맞게.")}</p>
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
              <p>{t("부담 없이 돌아올 수 있는 연습 습관을 만들어요.")}</p>
            </div>
          </div>
          <div className="setting-row">
            <div>
              <label htmlFor="ui-language">{t("화면 언어")}</label>
              <p>{t("메뉴·버튼·안내 문구의 언어를 바꿔요.")}</p>
            </div>
            <select
              id="ui-language"
              value={language}
              disabled={languageSaving || busy}
              onChange={(e) =>
                void onLanguageChange(e.target.value as Settings["uiLanguage"])
              }
            >
              <option value="ko" lang="ko">
                한국어
              </option>
              <option value="en" lang="en">
                English
              </option>
            </select>
          </div>
          <div className="setting-row">
            <div>
              <label htmlFor="example-voice">{t("예문 목소리")}</label>
              <p>{t("두 목소리 모두 맥에서 무료로 영어를 읽어요.")}</p>
            </div>
            <select
              id="example-voice"
              value={voice}
              onChange={(e) => setVoice(e.target.value as Settings["voice"])}
            >
              <option value="heart">Heart · Kokoro</option>
              <option value="serena">Serena · Kitten Nano</option>
            </select>
          </div>
          <div className="setting-row">
            <div>
              <label htmlFor="daily-goal">{t("하루 연습 목표")}</label>
              <p>{t("짧게라도 매일, 한 문장씩.")}</p>
            </div>
            <select
              id="daily-goal"
              value={goal}
              onChange={(e) => setGoal(Number(e.target.value))}
            >
              {[1, 2, 3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {t(n === 1 ? "하루 {count}문장" : "하루 {count}문장씩", {
                    count: n,
                  })}
                </option>
              ))}
            </select>
          </div>
          <div className="setting-row">
            <div>
              <label htmlFor="show-korean">{t("한국어 뜻 표시")}</label>
              <p>
                {t("예문의 한국어 뜻은 화면 언어와 별도로 선택할 수 있어요.")}
              </p>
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
              <label htmlFor="speech-rate">{t("예문 말하기 속도")}</label>
              <p>{t("내게 편안한 속도로 먼저 들어보세요.")}</p>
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
                aria-label={t("설정한 속도로 들어보기")}
                disabled={previewing}
                onClick={() => {
                  setPreviewing(true);
                  void api
                    .speak("A little practice, every day.", rate, voice)
                    .catch((e) => setError(cleanError(e)))
                    .finally(() => setPreviewing(false));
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
              <h2>Real feedback. Entirely on your Mac.</h2>
              <p>
                {t(
                  "발음 평가까지 무료예요. 계정이나 API 키를 만들 필요가 없어요.",
                )}
              </p>
            </div>
          </div>
          <div className="provider-intro">
            <span className="provider-logo">
              <AudioLogo />
            </span>
            <div>
              <strong>Pronunciada · ZIPA</strong>
              <span>{t("내장 로컬 모델 · CPU · 단어·음소별 피드백")}</span>
            </div>
            <span className="provider-status connected">
              {t("무료 · 오프라인")}
            </span>
          </div>
          <div className="cloud-explainer">
            <LockKeyhole size={19} />
            <p>
              {t("설치 파일에 실행 엔진과 모델을 함께 넣었어요.")}{" "}
              <strong>
                {t("녹음과 연습 문장은 맥 밖으로 전송되지 않아요.")}
              </strong>{" "}
              {t(
                "인터넷을 끊어도 예문 듣기·녹음·발음 평가를 사용할 수 있어요.",
              )}
            </p>
          </div>
          <p className="model-note">
            {t(
              "문장 점수는 전문가 평가를 학습한 모델의 예측이에요. 단어·음소 수용도는 모델이 추정한 발음 적합 확률이며 문장 점수와 같은 지표가 아니에요. 억양·녹음 환경에 따라 오탐이 있을 수 있어요. 강한 억양이나 소음에서는 참고로만 사용해 주세요.",
            )}
          </p>
        </section>
        {error && (
          <div className="error-message" role="alert">
            {t(error)}
          </div>
        )}
        {message && (
          <div className="success-message" role="status">
            <Check size={17} />
            {t(message)}
          </div>
        )}
        <div className="settings-save">
          <span>
            <LockKeyhole size={14} />
            {t("설정과 연습 기록은 내 맥에 저장돼요.")}
          </span>
          <button className="button primary" disabled={busy}>
            <Save size={17} />
            {busy ? t("저장 중…") : t("설정 저장하기")}
          </button>
        </div>
      </form>
      <section className="settings-section data-section">
        <div className="settings-section-title">
          <span className="settings-number peach">03</span>
          <div>
            <h2>Your practice belongs to you.</h2>
            <p>
              {t(
                "최대 1,000개의 최근 기록을 저장해요. 음성 파일은 남기지 않아요.",
              )}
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
            {t("기록 내보내기")}
          </button>
          <button
            className="text-button danger-text"
            disabled={busy}
            onClick={() => {
              setDeleteError("");
              setConfirmDelete(true);
            }}
          >
            <Trash2 size={16} />
            {t("모든 연습 기록 삭제")}
          </button>
        </div>
        <Dialog
          open={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          title={t("연습 기록을 삭제할까요?")}
          closeLabel={t("삭제 확인 닫기")}
          initialFocus="[data-safe-cancel]"
          className="delete-dialog"
          dismissible={!busy}
        >
          <p>{t("저장한 문장·메모·점수를 모두 삭제해요. 되돌릴 수 없어요.")}</p>
          <div className="dialog-actions">
            <button
              type="button"
              data-safe-cancel
              className="button secondary"
              disabled={busy}
              onClick={() => setConfirmDelete(false)}
            >
              {t("취소")}
            </button>
            <button
              className="button danger"
              disabled={busy}
              onClick={() => void remove()}
            >
              {t("기록 모두 삭제하기")}
            </button>
          </div>
        </Dialog>
      </section>
      <div className="about-line">
        <span className="small-brand">sayday.</span>
        <span>Version 1.6.0</span>
      </div>
      <p className="accent-footnote">
        {t("Voxlect 악센트 분석 모델은 비상업적 이용만 지원해요.")}
      </p>
      {deleteError && (
        <p className="error-message" role="alert">
          {t(deleteError)}
        </p>
      )}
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
