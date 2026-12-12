/**
 * 계정 삭제 중 "다시 로그인"(403 AUTH_REAUTH_REQUIRED)으로 나갔다 돌아오는 흐름의 표시.
 * 세션 저장소에 user id·시각만 둔다(민감 정보 없음). 다른 계정으로 로그인했거나
 * 오래된(30분 초과) 표시는 무시한다.
 */
const KEY = "archive.pendingAccountDelete";
const MAX_AGE_MS = 30 * 60 * 1000;

interface Marker {
  userId: string;
  at: number;
}

export function markPendingAccountDelete(userId: string): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ userId, at: Date.now() } satisfies Marker));
  } catch {
    /* 저장소 접근 불가 — 재개 없이 진행 */
  }
}

/** 이 사용자의 유효한 재개 표시가 있는지. 다른 계정·만료·깨진 값이면 지우고 false. */
export function hasPendingAccountDelete(userId: string | null | undefined): boolean {
  if (!userId) return false;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return false;
    const m = JSON.parse(raw) as Partial<Marker>;
    const ok = m.userId === userId && typeof m.at === "number" && Date.now() - m.at < MAX_AGE_MS;
    if (!ok) sessionStorage.removeItem(KEY);
    return ok;
  } catch {
    return false;
  }
}

export function clearPendingAccountDelete(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* 무시 */
  }
}
