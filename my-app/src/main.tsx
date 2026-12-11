import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/app/styles/index.css";
import App from "@/app/App";
import { captureUnsubscribeToken } from "@/shared/lib/unsubscribeToken";

// 수신 거부 토큰은 렌더·지연 로드 전에 주소창에서 지운다.
captureUnsubscribeToken();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
