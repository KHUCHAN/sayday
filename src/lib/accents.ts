export const accentLabels = [
  "east_asia",
  "english",
  "germanic",
  "irish",
  "north_america",
  "northern_irish",
  "oceania",
  "other",
  "romance",
  "scottish",
  "semitic",
  "slavic",
  "south_african",
  "southeast_asia",
  "south_asia",
  "welsh",
] as const;
export type AccentLabel = (typeof accentLabels)[number];
export const accentNames: Record<AccentLabel, string> = {
  east_asia: "동아시아 계열",
  english: "잉글랜드 영어 계열",
  germanic: "게르만어권 계열",
  irish: "아일랜드 계열",
  north_america: "북미 영어 계열",
  northern_irish: "북아일랜드 계열",
  oceania: "오세아니아 계열",
  other: "기타 계열",
  romance: "로망스어권 계열",
  scottish: "스코틀랜드 계열",
  semitic: "셈어권 계열",
  slavic: "슬라브어권 계열",
  south_african: "남아프리카 계열",
  southeast_asia: "동남아시아 계열",
  south_asia: "남아시아 계열",
  welsh: "웨일스 계열",
};
export const accentPrompt =
  "On my way to class this morning, I stopped at a small coffee shop near the station. The weather was warm, so I sat outside for a few minutes. Tomorrow, I will meet my friends after work and we will decide where to have dinner.";
