import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { english } from "./translations";

export type UiLanguage = "ko" | "en";
type Variables = Record<string, string | number>;
export function translate(
  language: UiLanguage,
  key: string,
  variables: Variables = {},
) {
  const canonical = key.replace(/\s+/g, " ").trim();
  const translated = language === "en" ? english[canonical] : undefined;
  const value =
    translated === undefined
      ? key
      : `${/^\s/.test(key) ? " " : ""}${translated}${/\s$/.test(key) ? " " : ""}`;
  return value.replace(/\{(\w+)\}/g, (whole, name: string) =>
    variables[name] === undefined ? whole : String(variables[name]),
  );
}
const cacheKey = "sayday-ui-language";
export function cachedLanguage(): UiLanguage {
  try {
    return localStorage.getItem(cacheKey) === "en" ? "en" : "ko";
  } catch {
    return "ko";
  }
}
const LocaleContext = createContext({
  language: "ko" as UiLanguage,
  setLanguage: (_language: UiLanguage) => {},
  t: (key: string, variables?: Variables) => translate("ko", key, variables),
});
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<UiLanguage>(cachedLanguage);
  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem(cacheKey, language);
    } catch {
      /* Desktop settings remain authoritative. */
    }
  }, [language]);
  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t: (key: string, variables?: Variables) =>
        translate(language, key, variables),
    }),
    [language],
  );
  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}
export function useLocale() {
  return useContext(LocaleContext);
}
export function intlLocale(language: UiLanguage) {
  return language === "en" ? "en-US" : "ko-KR";
}
