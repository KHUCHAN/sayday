export const l1Models = ["wav2vec2", "distilhubert"] as const;
export type L1ModelId = (typeof l1Models)[number];
export const l1Labels = [
  "Arabic",
  "Dutch",
  "English",
  "French",
  "German",
  "Hindi",
  "Korean",
  "Mandarin",
  "Portuguese",
  "Russian",
  "Spanish",
  "Turkish",
  "Vietnamese",
] as const;
export type L1Label = (typeof l1Labels)[number];
export const l1Names: Record<L1Label, string> = {
  Arabic: "아랍어 영향",
  Dutch: "네덜란드어 영향",
  English: "영어 모어 계열",
  French: "프랑스어 영향",
  German: "독일어 영향",
  Hindi: "힌디어 영향",
  Korean: "한국어 영향",
  Mandarin: "중국어(만다린) 영향",
  Portuguese: "포르투갈어 영향",
  Russian: "러시아어 영향",
  Spanish: "스페인어 영향",
  Turkish: "튀르키예어 영향",
  Vietnamese: "베트남어 영향",
};
export const l1Specs: Record<
  L1ModelId,
  {
    name: string;
    labels: readonly L1Label[];
    limitation: string;
    validation: string;
  }
> = {
  wav2vec2: {
    name: "Wav2Vec2 · 11개 계열",
    labels: [
      "Arabic",
      "Dutch",
      "English",
      "French",
      "German",
      "Korean",
      "Mandarin",
      "Portuguese",
      "Russian",
      "Spanish",
      "Turkish",
    ],
    limitation:
      "영어 모어 계열은 미국·영국을 구분하지 않아요. 실제 음성 시험에서도 오분류가 많았어요. 지원 범위 밖의 목소리도 기존 후보 중 하나로 분류돼요.",
    validation:
      "10초 실제 녹음 시험: 한국어 30명 중 15명, 별도 중국어 125명 중 23명에서 모어를 1위로 맞혔어요. 한국어 시험은 학습 자료와 겹칠 수 있어요. 중국어 자료는 짧은 문장을 이어 붙인 음성이에요.",
  },
  distilhubert: {
    name: "DistilHuBERT · 6개 계열 · 비교용",
    labels: ["Arabic", "Hindi", "Korean", "Mandarin", "Spanish", "Vietnamese"],
    limitation:
      "영어 원어민·알 수 없음 항목이 없어요. 미국인 음성도 6개 모어 중 하나로 강제 분류돼요. 개발자도 새로운 목소리에서는 부정확하다고 밝혔어요.",
    validation:
      "10초 실제 녹음 시험: 한국어 30명 중 0명, 별도 중국어 125명 중 6명에서 모어를 1위로 맞혔어요. 학습 코퍼스 밖에서 정확도가 매우 낮아 비교용으로만 제공해요.",
  },
};
