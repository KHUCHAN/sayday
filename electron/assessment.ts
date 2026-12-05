import { assessmentSchema } from "../src/lib/schema";
import type { Assessment } from "../src/lib/types";
type RecordLike = Record<string, unknown>;
const obj = (v: unknown): RecordLike =>
  v && typeof v === "object" ? (v as RecordLike) : {};
const metric = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 100)
    throw new Error(
      "모델이 유효한 점수를 반환하지 않았어요. 다시 시도해 주세요.",
    );
  return Math.round(v * 10) / 10;
};
const optionalMetric = (v: unknown) =>
  v === undefined || v === null ? null : metric(v);
export function parseAssessment(raw: unknown): Assessment {
  const root = obj(raw);
  if (root.RecognitionStatus !== "Success")
    throw new Error(
      root.RecognitionStatus === "NoMatch"
        ? "음성을 알아듣지 못했어요. 조용한 곳에서 다시 녹음해 주세요."
        : "음성 평가를 완료하지 못했어요. 다시 녹음해 주세요.",
    );
  const best = obj(Array.isArray(root.NBest) ? root.NBest[0] : null);
  // REST exposes scores directly; SDK responses can nest them under PronunciationAssessment.
  const scores = best.PronunciationAssessment
    ? obj(best.PronunciationAssessment)
    : best;
  const words = Array.isArray(best.Words)
    ? best.Words.map((item: unknown) => {
        const word = obj(item);
        const pa = word.PronunciationAssessment
          ? obj(word.PronunciationAssessment)
          : word;
        return {
          word: String(word.Word ?? ""),
          accuracy: optionalMetric(pa.AccuracyScore),
          error: String(pa.ErrorType ?? "None"),
          offset: Number(word.Offset ?? 0) / 10_000_000,
          duration: Number(word.Duration ?? 0) / 10_000_000,
          phonemes: Array.isArray(word.Phonemes)
            ? word.Phonemes.map((p: unknown) => {
                const ph = obj(p);
                const ppa = ph.PronunciationAssessment
                  ? obj(ph.PronunciationAssessment)
                  : ph;
                return {
                  phoneme: String(ph.Phoneme ?? ""),
                  accuracy: optionalMetric(ppa.AccuracyScore),
                };
              })
            : [],
        };
      })
    : [];
  return assessmentSchema.parse({
    provider: "azure",
    transcript: String(best.Display ?? root.DisplayText ?? best.Lexical ?? ""),
    accuracy: metric(scores.AccuracyScore),
    fluency: metric(scores.FluencyScore),
    completeness: metric(scores.CompletenessScore),
    pronunciation: metric(scores.PronScore),
    words,
  });
}
export function validateWav(input: Uint8Array): number {
  if (input.byteLength < 44 || input.byteLength > 960_044)
    throw new Error("0.5~30초의 WAV 음성을 사용해 주세요.");
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const text = (start: number, n: number) =>
    String.fromCharCode(...input.slice(start, start + n));
  if (
    text(0, 4) !== "RIFF" ||
    text(8, 4) !== "WAVE" ||
    text(12, 4) !== "fmt " ||
    view.getUint32(16, true) !== 16 ||
    view.getUint16(20, true) !== 1 ||
    view.getUint16(22, true) !== 1 ||
    view.getUint32(24, true) !== 16000 ||
    view.getUint16(34, true) !== 16 ||
    text(36, 4) !== "data" ||
    view.getUint32(40, true) !== input.byteLength - 44
  )
    throw new Error(
      "16kHz 모노 PCM WAV 형식이 필요해요. 앱에서 다시 가져와 주세요.",
    );
  const duration = (input.byteLength - 44) / 32000;
  if (duration < 0.5 || duration > 30)
    throw new Error("0.5~30초 길이의 음성을 사용해 주세요.");
  return duration;
}
export async function assessAzure(
  endpoint: string,
  key: string,
  audio: Uint8Array,
  referenceText: string,
  fetcher: typeof fetch = fetch,
): Promise<Assessment> {
  validateWav(audio);
  const header = Buffer.from(
    JSON.stringify({
      ReferenceText: referenceText,
      GradingSystem: "HundredMark",
      Granularity: "Phoneme",
      Dimension: "Comprehensive",
      EnableMiscue: true,
      PhonemeAlphabet: "IPA",
    }),
  ).toString("base64");
  let response: Response;
  try {
    response = await fetcher(
      `${endpoint.replace(/\/$/, "")}/stt/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`,
      {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": key,
          "Pronunciation-Assessment": header,
          "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
          Accept: "application/json",
        },
        body: Buffer.from(audio),
        signal: AbortSignal.timeout(25_000),
        redirect: "error",
      },
    );
  } catch {
    throw new Error(
      "음성 서비스에 연결하지 못했어요. 인터넷과 엔드포인트를 확인한 후 다시 시도해 주세요.",
    );
  }
  if (!response.ok) {
    if ([401, 403].includes(response.status))
      throw new Error(
        "Speech 키 또는 엔드포인트가 맞지 않아요. 설정에서 확인해 주세요.",
      );
    if (response.status === 429)
      throw new Error(
        "음성 서비스 사용량 한도에 도달했어요. 잠시 후 다시 시도해 주세요.",
      );
    throw new Error(
      `음성 서비스가 응답하지 못했어요 (${response.status}). 녹음은 유지되어 있어요. 다시 시도해 주세요.`,
    );
  }
  try {
    return parseAssessment(await response.json());
  } catch (error) {
    if (error instanceof SyntaxError)
      throw new Error("음성 서비스 응답을 읽지 못했어요. 다시 시도해 주세요.");
    throw error;
  }
}
