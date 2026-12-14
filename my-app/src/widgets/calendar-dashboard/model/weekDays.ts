import { addDays, fromDateKey, toDateKey } from "@/shared/lib/date";

/** 주 시작 요일. 설정 값은 `useWeekStartPreference()` 로 읽는다. */
export type WeekStart = "mon" | "sun";

/** 0=일 … 6=토 기준으로 주 시작 요일의 요일 번호. */
export function weekStartDay(weekStart: WeekStart): number {
  return weekStart === "sun" ? 0 : 1;
}

/** anchor 가 든 주의 7일(주 시작 요일부터). */
export function weekDays(anchor: Date, weekStart: WeekStart): Date[] {
  const a = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 12);
  const back = (a.getDay() - weekStartDay(weekStart) + 7) % 7;
  const first = addDays(a, -back);
  return Array.from({ length: 7 }, (_, i) => addDays(first, i));
}

/** dateKey 가 든 주의 첫날 dateKey. */
export function weekStartOf(dateKey: string, weekStart: WeekStart): string {
  return toDateKey(weekDays(fromDateKey(dateKey), weekStart)[0]);
}

/** 그 달 1일이 든 주의 첫날(월간·미니 달력 칸의 첫 칸). */
export function monthGridStart(dateKey: string, weekStart: WeekStart): string {
  return weekStartOf(`${dateKey.slice(0, 8)}01`, weekStart);
}

/** 요일 머리글 순서(0=일 … 6=토 의 요일 번호 배열). */
export function weekdayOrder(weekStart: WeekStart): number[] {
  const s = weekStartDay(weekStart);
  return Array.from({ length: 7 }, (_, i) => (s + i) % 7);
}
