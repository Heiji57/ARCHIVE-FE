/**
 * Access token 은 메모리에만 보관한다 (localStorage 저장 X → XSS 노출 최소화).
 * 새로고침 시 사라지므로, 앱 시작 시 refresh 쿠키로 silent refresh 하여 복원한다.
 */
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

let epoch = 0;

/** 로그인 세션 번호. 토큰이 비워질 때(로그아웃, 세션 만료) 오른다. 밀린 요청이 다음 계정으로 나가지 않게 견준다. */
export function getSessionEpoch(): number {
  return epoch;
}

export function setAccessToken(token: string | null): void {
  if (token === null) epoch += 1;
  accessToken = token;
}
