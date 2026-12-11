/**
 * 주간 이메일 수신 거부 확인 화면 — `/unsubscribe?token=…` (로그인 불필요).
 * 메일 링크(GET /settings/email-digest/unsubscribe)는 상태를 바꾸지 않고 여기로 303 리다이렉트한다
 * (메일 보안 스캐너가 링크를 미리 열어도 구독이 풀리지 않게). 사용자가 버튼을 눌러야 POST 로 해지한다.
 * 토큰은 main.tsx 부트스트랩에서 렌더 전에 주소창에서 지워 보관한다(shared/lib/unsubscribeToken).
 */
import { useState } from "react";
import { apiUnsubscribeEmailDigest, USE_API } from "@/shared/api";
import { getUnsubscribeToken } from "@/shared/lib/unsubscribeToken";
import { useTranslation } from "@/shared/lib/i18n";
import { AuthShell } from "@/widgets/auth";

export function UnsubscribePage() {
  const { t } = useTranslation();
  const [token] = useState(getUnsubscribeToken);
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
      {!USE_API ? (
        // mock 모드에는 메일·서버가 없다 — 호출하지 않고 안내만.
        <p>{t("integration.serverOnly")}</p>
      ) : !token ? (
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
