/**
 * 메신저 연동 API(Discord, Slack).
 *
 * - GET    /chat/connections               연결 상태와 알림 설정 (discord, slack 둘 다)
 * - POST   /chat/{provider}/connect/init   연결 시작 (authorizeUrl → 팝업)
 * - PATCH  /chat/{provider}                알림 설정 (보낸 필드만)
 * - POST   /chat/{provider}/send-now       회고 알림 지금 받기
 * - DELETE /chat/{provider}                연결 해제
 *
 * 콜백은 `{ type: "chat_connected", provider }` / `{ type: "chat_error", provider, error }` 를 postMessage 한다.
 */
import { request } from "./client";
import { isApiError } from "./errors";
import type { components } from "./schema";

export type ChatConnection = components["schemas"]["ChatConnectionResponse"];
export type ChatProvider = ChatConnection["provider"];
export type ChatPatch = components["schemas"]["UpdateChatConnectionRequest"];

/** 메신저 연결 상태. 이 API 가 없는 옛 서버(404)면 빈 목록 — 화면은 "준비 중"으로 보인다. */
export async function apiListChatConnections(): Promise<ChatConnection[]> {
  try {
    return (await request<ChatConnection[]>("/chat/connections")) ?? [];
  } catch (e) {
    if (isApiError(e) && e.httpStatus === 404) return [];
    throw e;
  }
}

export function apiUpdateChat(provider: ChatProvider, patch: ChatPatch): Promise<ChatConnection> {
  return request<ChatConnection>(`/chat/${provider}`, { method: "PATCH", body: patch });
}

export async function apiSendChatNow(provider: ChatProvider): Promise<void> {
  await request(`/chat/${provider}/send-now`, { method: "POST" });
}

export async function apiDisconnectChat(provider: ChatProvider): Promise<void> {
  await request(`/chat/${provider}`, { method: "DELETE" });
}

/** 팝업이 보낸 값이 이 메신저의 연결 결과면 꺼낸다. 다른 메시지면 null. */
export function readChatMessage(data: unknown, provider: ChatProvider): { ok: boolean; error?: string } | null {
  if (!data || typeof data !== "object") return null;
  const m = data as { type?: unknown; provider?: unknown; error?: unknown };
  if (m.provider !== provider) return null;
  if (m.type === "chat_connected") return { ok: true };
  if (m.type === "chat_error") return { ok: false, error: typeof m.error === "string" ? m.error : "CHAT_OAUTH_FAILED" };
  return null;
}

/** 연결 시작: 동의 화면을 팝업으로 열고 결과를 기다린다. 우리 origin 에서 온 메시지만 믿는다. */
export async function apiConnectChat(provider: ChatProvider): Promise<{ ok: boolean; error?: string }> {
  let url: string;
  try {
    url = (await request<{ authorizeUrl: string }>(`/chat/${provider}/connect/init`, { method: "POST" })).authorizeUrl;
  } catch (e) {
    return { ok: false, error: isApiError(e) ? e.code : "init-failed" };
  }
  return new Promise((resolve) => {
    const popup = window.open(url, "chat-connect", "width=600,height=800");
    if (!popup) return resolve({ ok: false, error: "popup-blocked" });
    const finish = (result: { ok: boolean; error?: string }) => {
      window.removeEventListener("message", onMessage);
      window.clearInterval(timer);
      resolve(result);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const result = readChatMessage(event.data, provider);
      if (result) finish(result);
    };
    window.addEventListener("message", onMessage);
    const timer = window.setInterval(() => {
      if (popup.closed) finish({ ok: false, error: "popup-closed" });
    }, 500);
  });
}
