/**
 * Google Calendar 연동 도메인 타입.
 * 연결/해제는 /calendar/* 엔드포인트로 제공한다.
 * Google Calendar 이벤트는 이제 Todo로 승격되어 별도 CalendarEvent 타입이 없다.
 */

/**
 * 캘린더 연결 상태.
 *  - "unknown": 아직 확인 전(프로브 미완료)
 *  - "connected": 정상 연결됨
 *  - "needs-reauth": 연결되어 있으나 토큰 무효 → 재연결 유도
 *  - "not-connected": 미연결
 */
export type CalendarStatus =
  | "unknown"
  | "connected"
  | "needs-reauth"
  | "not-connected";

export interface CalendarState {
  status: CalendarStatus;
  /** 연결된 Google 계정 식별자 (GET /calendar/connection). */
  googleUserId: string | null;
  /** 마지막 동기화 시각 (ISO). */
  lastSyncedAt: string | null;
}

export const INITIAL_CALENDAR_STATE: CalendarState = {
  status: "unknown",
  googleUserId: null,
  lastSyncedAt: null,
};

// ─── 사용자 캘린더 (GET /calendars) ─────────────────────────────────────────

/** 팔레트 색 코드 c1~c8 (api.yaml CalendarResponse.color / TagResponse.color). */
export type PaletteColor = "c1" | "c2" | "c3" | "c4" | "c5" | "c6" | "c7" | "c8";
export const PALETTE_COLORS: PaletteColor[] = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"];

/** 사용자 캘린더. 할 일의 calendarId 가 가리킨다(null = 기본 캘린더). */
export interface UserCalendar {
  id: string;
  name: string;
  color: PaletteColor;
  sortOrder: number;
  isDefault: boolean;
  /** 이 캘린더의 할 일을 Google 캘린더로 보낼지. */
  pushToGoogle: boolean;
  createdAt: string;
}

/**
 * 리디자인 화면이 쓰는 이름. 색 팔레트는 서버 CalendarResponse.color 와 같은 c1~c8 이다
 * (토큰 `--cal-<color>` — app/styles/tokens/redesign.css). 데모 캘린더(개인, ARCHIVE 팀, 스터디)도 같은 모양.
 */
export type CalendarColor = PaletteColor;
export const CALENDAR_COLORS = PALETTE_COLORS;
