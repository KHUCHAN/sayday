export const accentLabels = [
  "england",
  "us",
  "canada",
  "australia",
  "indian",
  "scotland",
  "ireland",
  "african",
  "malaysia",
  "newzealand",
  "southatlandtic",
  "bermuda",
  "philippines",
  "hongkong",
  "wales",
  "singapore",
] as const;
export type AccentLabel = (typeof accentLabels)[number];
export const accentNames: Record<AccentLabel, string> = {
  us: "미국식 영어",
  england: "영국 잉글랜드 계열",
  canada: "캐나다 계열",
  australia: "호주 계열",
  indian: "인도 계열",
  scotland: "스코틀랜드 계열",
  ireland: "아일랜드 계열",
  african: "아프리카권 계열",
  malaysia: "말레이시아 계열",
  newzealand: "뉴질랜드 계열",
  southatlandtic: "남대서양권 계열",
  bermuda: "버뮤다 계열",
  philippines: "필리핀 계열",
  hongkong: "홍콩 계열",
  wales: "웨일스 계열",
  singapore: "싱가포르 계열",
};
export const accentPrompt =
  "On my way to class this morning, I stopped at a small coffee shop near the station. The weather was warm, so I sat outside for a few minutes. Tomorrow, I will meet my friends after work and we will decide where to have dinner.";
