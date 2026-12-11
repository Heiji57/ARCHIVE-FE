export type OAuthProvider = "github" | "google";

export interface User {
  id: string;
  email: string;
  /** ISO 3166-1 alpha-2 국가 코드 (서버 제공). */
  country: string;
  /** ISO 3166-2 하위지역 코드 — 단일 tz 국가는 null. */
  region: string | null;
  /** IANA timezone (서버가 country/region 으로 계산). 날짜 표시용. */
  timezone: string;
  /** 서버 표시 이름(없으면 email local-part 폴백). */
  displayName: string;
  /** 서버에 표시 이름이 실제로 있는지(false 면 displayName 은 폴백 값 — 계정 삭제 확인은 이메일로). */
  hasServerDisplayName?: boolean;
  /** 프로필 사진 주소(운영 CDN 절대 주소 / 개발 상대 경로). 없으면 null. */
  avatarUrl: string | null;
  /** 아래 2개는 API 미제공 — 클라 전용(표시·호환용). */
  oauthProvider: OAuthProvider | null;
  createdAt: string;
}
