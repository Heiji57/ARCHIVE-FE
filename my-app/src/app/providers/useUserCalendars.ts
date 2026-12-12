import { useUserColors, type UserCalendarColor } from "@/shared/lib/userColors";

/**
 * 사용자 캘린더 목록(GET /calendars) — 할 일 상세의 캘린더 선택에 쓴다.
 * UserColorsProvider 가 한 번 불러온 값을 쓴다(설정에서 바꾸면 refresh 로 갱신).
 * mock/데모에서는 빈 목록(선택 칸을 숨긴다).
 */
export function useUserCalendars(): UserCalendarColor[] {
  return useUserColors().calendars;
}
