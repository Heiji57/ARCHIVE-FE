import { useArchiveApp } from "@/app/providers/useArchiveApp";
import type { WeekStart } from "./weekDays";

/**
 * 주 시작 요일(설정 > 할 일과 캘린더). 실제 모드는 서버 설정(SettingsResponse.weekStart),
 * 데모는 같은 설정 상태(처음 값 일요일 — 시안과 같음)에서 읽는다.
 * 주간 칸, 미니 달력, 월간이 모두 이 값을 쓴다.
 */
export function useWeekStartPreference(): WeekStart {
  return useArchiveApp().state.settings.weekStart;
}
