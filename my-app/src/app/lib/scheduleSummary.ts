/**
 * Pure logic to determine which auto-summary periods have "ended" since the
 * last schedule check. The provider effect runs this on mount and dispatches
 * one summary/start per detected boundary.
 */
import type { SummaryKind } from "@/entities/summary/model/types";
import {
  addDays,
  endOfMonth,
  endOfYear,
  startOfWeekFor,
  toDateKey,
  type WeekStartDay,
} from "@/shared/lib/date";

export interface ScheduleEvent {
  kind: SummaryKind;
  targetDateKey: string;
  /** ISO timestamp of the boundary that triggered this. */
  boundaryAt: string;
}

export function detectOverdueSchedules(
  lastCheckIso: string | null,
  enabled: { weekly: boolean; monthly: boolean; yearly: boolean },
  now = new Date(),
  /** 사용자 주 시작 요일(mock 주간 요약 경계). */
  weekStart: WeekStartDay = "mon",
): ScheduleEvent[] {
  const events: ScheduleEvent[] = [];
  const last = lastCheckIso ? new Date(lastCheckIso) : null;

  // Helper: was the boundary date crossed since last check?
  const crossed = (boundary: Date) => {
    if (boundary.getTime() > now.getTime()) return false; // future
    if (!last) return true; // no prior record -> treat as crossed
    return boundary.getTime() > last.getTime();
  };

  // Weekly: 이번 주 첫날 00:00 = 지난주(사용자 weekStart 기준)가 끝난 경계.
  // (예전 구현은 다가오는 주말을 경계로 잡아 항상 "미래"라 발화하지 않았고, 일요일 시작으로 고정돼 있었다.)
  if (enabled.weekly) {
    const thisWeekStart = startOfWeekFor(now, weekStart);
    const boundary = new Date(
      thisWeekStart.getFullYear(),
      thisWeekStart.getMonth(),
      thisWeekStart.getDate(),
      0,
      0,
      0,
    );
    if (crossed(boundary)) {
      events.push({
        kind: "weekly",
        // 지난주 마지막 날 — completeSummaryFor 가 이 날짜가 속한 주(weekStart 기준)를 요약한다.
        targetDateKey: toDateKey(addDays(thisWeekStart, -1)),
        boundaryAt: boundary.toISOString(),
      });
    }
  }

  // Monthly: midnight after the last day of the previous month
  if (enabled.monthly) {
    const lastMonthEnd = endOfMonth(
      new Date(now.getFullYear(), now.getMonth() - 1, 15),
    );
    const boundary = new Date(
      lastMonthEnd.getFullYear(),
      lastMonthEnd.getMonth() + 1,
      1,
      0,
      0,
      0,
    );
    if (crossed(boundary)) {
      events.push({
        kind: "monthly",
        targetDateKey: toDateKey(lastMonthEnd),
        boundaryAt: boundary.toISOString(),
      });
    }
  }

  // Yearly: midnight Jan 1 after the last completed year
  if (enabled.yearly) {
    const lastYearEnd = endOfYear(
      new Date(now.getFullYear() - 1, 6, 15),
    );
    const boundary = new Date(lastYearEnd.getFullYear() + 1, 0, 1, 0, 0, 0);
    if (crossed(boundary)) {
      events.push({
        kind: "yearly",
        targetDateKey: toDateKey(lastYearEnd),
        boundaryAt: boundary.toISOString(),
      });
    }
  }

  return events;
}
