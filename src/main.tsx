import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/nunito";
import "@fontsource-variable/dm-sans";
import "@fontsource/noto-sans-kr/400.css";
import "@fontsource/noto-sans-kr/500.css";
import "./styles.css";
import { App } from "./App";
import { LocaleProvider, useLocale } from "./lib/i18n";
function StartupError() {
  const { t } = useLocale();
  return (
    <main className="fatal">
      <h1>{t("잠깐, 다시 시작해 볼까요?")}</h1>
      <p>{t("화면을 불러오지 못했어요. 저장한 연습 기록은 그대로 있어요.")}</p>
      <button onClick={() => location.reload()}>{t("앱 다시 불러오기")}</button>
    </main>
  );
}
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <StartupError /> : this.props.children;
  }
}
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LocaleProvider>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </LocaleProvider>
  </React.StrictMode>,
);
