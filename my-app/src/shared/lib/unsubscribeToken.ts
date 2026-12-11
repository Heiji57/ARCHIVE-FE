/**
 * 주간 이메일 수신 거부 토큰(`/unsubscribe?token=…`)을 앱이 뜨기 전에 주소창에서 떼어 보관한다.
 * 화면(지연 로드) 코드·외부 요청이 생기기 전에 지워 기록·referrer 로 새지 않게 한다(지시서 7.5).
 */
let token: string | null = null;

/** main.tsx 부트스트랩에서 렌더 전에 한 번 부른다. */
export function captureUnsubscribeToken(): void {
  if (!window.location.pathname.startsWith("/unsubscribe")) return;
  // 이 화면에서 나가는 요청에 referrer 를 싣지 않는다.
  const meta = document.createElement("meta");
  meta.name = "referrer";
  meta.content = "no-referrer";
  document.head.appendChild(meta);
  try {
    const url = new URL(window.location.href);
    token = url.searchParams.get("token");
    if (token) {
      url.searchParams.delete("token");
      window.history.replaceState(window.history.state, "", url.pathname + url.search);
    }
  } catch {
    token = null;
  }
}

export function getUnsubscribeToken(): string | null {
  return token;
}
