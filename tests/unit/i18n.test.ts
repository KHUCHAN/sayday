import { describe, expect, it } from "vitest";
import { translate, intlLocale } from "../../src/lib/i18n";
import { settingsInputSchema } from "../../src/lib/schema";

describe("interface language", () => {
  it("translates complete interpolated messages and preserves Korean fallback and fragment spacing", () => {
    expect(translate("en", "오늘 {count}문장 완료", { count: 3 })).toBe(
      "3 sentences practiced today",
    );
    expect(translate("en", "  오늘의 연습 시작하기 \n")).toBe(
      " Start today's practice ",
    );
    expect(translate("ko", "오늘 {count}문장 완료", { count: 3 })).toBe(
      "오늘 3문장 완료",
    );
    expect(translate("en", "User's own words")).toBe("User's own words");
    expect(intlLocale("en")).toBe("en-US");
    expect(intlLocale("ko")).toBe("ko-KR");
  });
  it("accepts only supported language codes at the IPC boundary", () => {
    expect(settingsInputSchema.parse({ uiLanguage: "en" })).toEqual({
      uiLanguage: "en",
    });
    expect(settingsInputSchema.safeParse({ uiLanguage: "fr" }).success).toBe(
      false,
    );
    expect(settingsInputSchema.safeParse({ uiLanguage: null }).success).toBe(
      false,
    );
  });
});
