import { useLocale } from "../lib/i18n";
import {
  AudioLines,
  BarChart3,
  Ear,
  Globe2,
  Info,
  LockKeyhole,
  Mic,
} from "lucide-react";
import { Dialog } from "./Dialog";
import { accentLabels, accentNames } from "../lib/accents";

export function PracticeGuide({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useLocale();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("듣고, 말하고, 비교하기")}
      closeLabel={t("도움말 닫기")}
      className="practice-guide"
    >
      <img
        className="workflow-illustration"
        src="assets/practice-workflow-v1.png"
        width="1200"
        height="400"
        alt=""
      />
      <ol className="guide-steps">
        <li>
          <span>01</span>
          <h3>{t("듣기")}</h3>
          <p>{t("예문을 듣고 소리를 익혀요.")}</p>
        </li>
        <li>
          <span>02</span>
          <h3>{t("녹음")}</h3>
          <p>{t("문장을 따라 말하거나 파일을 가져와요.")}</p>
        </li>
        <li>
          <span>03</span>
          <h3>{t("비교")}</h3>
          <p>{t("평가 후 단어를 눌러 다시 들어요.")}</p>
        </li>
      </ol>
      <div className="guide-notes">
        <p>
          <Mic size={17} />
          <span>{t("발음 연습은 한 문장, 악센트 탐색은 10~30초예요.")}</span>
        </p>
        <p>
          <LockKeyhole size={17} />
          <span>{t("음성은 맥 안에서 분석하고 기록에 저장하지 않아요.")}</span>
        </p>
      </div>
      <div className="dialog-actions">
        <button className="button primary" onClick={onClose}>
          {t("연습 계속하기")}
        </button>
      </div>
    </Dialog>
  );
}

export function ScoreGuide({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useLocale();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("점수는 이렇게 읽어요")}
      closeLabel={t("점수 안내 닫기")}
    >
      <dl className="guide-definitions">
        <div>
          <dt>
            <BarChart3 size={21} />
            {t("문장 점수 ")}
            <small>/100</small>
          </dt>
          <dd>{t("문장 전체에 대한 모델의 예측이에요.")}</dd>
        </div>
        <div>
          <dt>
            <AudioLines size={21} />
            {t("단어·소리 수용도 ")}
            <small>%</small>
          </dt>
          <dd>
            {t(
              "해당 소리를 받아들일 가능성의 추정치예요. 문장 점수와는 다른 지표예요.",
            )}
          </dd>
        </div>
        <div>
          <dt>
            <Ear size={21} />
            {t("다시 들어볼 단어")}
          </dt>
          <dd>
            {t("주황색 표시는 확정 오류가 아니에요. 내 녹음과 비교해 보세요.")}
          </dd>
        </div>
      </dl>
      <p className="dialog-note">
        <Info size={17} />
        {t("소음 등으로 음성 품질이 낮으면 문장 점수를 숨겨요.")}
      </p>
      <div className="dialog-actions">
        <button className="button primary" onClick={onClose}>
          {t("확인")}
        </button>
      </div>
    </Dialog>
  );
}

export function AccentGuide({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useLocale();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("악센트 결과 이해하기")}
      closeLabel={t("악센트 안내 닫기")}
    >
      <dl className="guide-definitions">
        <div>
          <dt>
            <Globe2 size={21} />
            {t("가까운 소리의 계열")}
          </dt>
          <dd>
            {t(
              "지원되는 영어 악센트 안에서의 순서예요. 국적 확률이나 발음 점수가 아니에요.",
            )}
          </dd>
        </div>
        <div>
          <dt>{t("넓게 묶인 후보")}</dt>
          <dd>
            {t(
              "동아시아는 한국어·중국어 등을, 북미는 미국·캐나다 등을 함께 묶어요. 개별 국가를 구분할 수 없어요.",
            )}
          </dd>
        </div>
        <div>
          <dt>{t("앞뒤 구간 비교")}</dt>
          <dd>
            {t(
              "15초를 넘으면 앞뒤 15초를 종합해요. 구간별 후보가 달라질 수도 있어요.",
            )}
          </dd>
        </div>
      </dl>
      <details className="accent-supported">
        <summary>{t("지원하는 16개 계열 보기")}</summary>
        <div>
          {accentLabels.map((label) => (
            <span key={label}>{t(accentNames[label])}</span>
          ))}
        </div>
      </details>
      <p className="dialog-note">
        <Info size={17} />
        {t(
          "‘기타’도 학습된 계열이에요. 모르는 악센트를 확실히 거르는 항목은 없어요.",
        )}
      </p>
      <p className="dialog-legal">
        {t("Voxlect Small · 무료 로컬 분석 · 비상업적 이용")}
      </p>
      <div className="dialog-actions">
        <button className="button primary" onClick={onClose}>
          {t("확인")}
        </button>
      </div>
    </Dialog>
  );
}
