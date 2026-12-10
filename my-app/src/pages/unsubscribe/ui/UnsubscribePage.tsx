/**
 * 주간 이메일 수신 거부 확인 화면 — `/unsubscribe?token=…` (로그인 불필요).
 * 메일 링크(GET /settings/email-digest/unsubscribe)는 상태를 바꾸지 않고 여기로 303 리다이렉트한다
 * (메일 보안 스캐너가 링크를 미리 열어도 구독이 풀리지 않게). 사용자가 버튼을 눌러야 POST 로 해지한다.
 * 토큰은 화면에 들어오자마자 주소창에서 지운다 — 기록·분석 도구로 새지 않게(지시서 7.5).
 */
import { useState } from "react";
import { apiUnsubscribeEmailDigest } from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import { AuthShell } from "@/widgets/auth";

function takeTokenFromUrl(): string | null {
  try {
    const url = new URL(window.location.href);
    const token = url.searchParams.get("token");
    if (token) {
      url.searchParams.delete("token");
      window.history.replaceState(window.history.state, "", url.pathname + url.search);
    }
    return token;
  } catch {
    return null;
  }
}

export function UnsubscribePage() {
  const { t } = useTranslation();
  const [token] = useState(takeTokenFromUrl);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");

  const submit = async () => {
    if (!token) return;
    setState("busy");
    try {
      await apiUnsubscribeEmailDigest(token);
      setState("done");
    } catch {
      setState("error");
    }
  };

  return (
    <AuthShell title={t("unsubscribe.title")} subtitle={t("unsubscribe.subtitle")}>
      {!token ? (
        <p className="profile-error">{t("unsubscribe.invalid")}</p>
      ) : state === "done" ? (
        <p>{t("unsubscribe.done")}</p>
      ) : (
        <div className="profile-delete-body">
          <button
            type="button"
            className="btn btn-primary"
            disabled={state === "busy"}
            onClick={() => void submit()}
          >
            {t("unsubscribe.confirm")}
          </button>
          {state === "error" ? <p className="profile-error">{t("unsubscribe.invalid")}</p> : null}
          <a className="btn btn-utility" href="/">
            {t("unsubscribe.home")}
          </a>
        </div>
      )}
    </AuthShell>
  );
}
