import type { AiSuggestion as ServerSuggestion } from "@/entities/ai/model/types";
import type { Todo } from "@/entities/todo/model/types";
import { utcISOToLocalTime } from "@/shared/lib/date";
import type { AiSuggestion } from "./demoSuggestions";

/** 화면의 묶음: 놓친 할 일 / 이 시간에 어때요(빈 칸·습관) / 커밋 연관. */
export const SUGGESTION_GROUPS = [
  { id: "missed", kinds: ["overdue"] },
  { id: "time", kinds: ["free_slot", "habit"] },
  { id: "commit", kinds: ["commit_match"] },
] as const satisfies ReadonlyArray<{ id: string; kinds: ReadonlyArray<AiSuggestion["kind"]> }>;

export type SuggestionGroupId = (typeof SUGGESTION_GROUPS)[number]["id"];

/** 서버 추천 → 화면 모양. 시간 칸(slot, UTC)은 사용자 시간대의 "HH:mm" 으로 바꿔 캘린더 흐린 칸에 놓는다. */
export function fromServer(s: ServerSuggestion, todayKey: string, timeZone?: string): AiSuggestion {
  const patchDate = s.actions.map((a) => a.patch["date_key"]).find((d): d is string => typeof d === "string");
  return {
    id: s.id,
    kind: s.kind,
    todoId: s.todoId,
    title: s.title,
    reason: s.reason,
    learned: s.learned,
    // 칸은 조회한 날(오늘)의 것이다.
    dateKey: s.slot ? todayKey : (patchDate ?? todayKey),
    startTime: s.slot ? utcISOToLocalTime(s.slot.start, timeZone) : null,
    endTime: s.slot ? utcISOToLocalTime(s.slot.end, timeZone) : null,
    actions: s.actions.map((a) => ({ code: a.code, label: a.label, patch: {} })),
  };
}

/**
 * 추천을 받은 뒤 사용자가 그 할 일을 끝냈거나 옮겼으면 더 권하지 않는다.
 * 화면에 불러온 할 일만 알 수 있다. 모르면 서버가 준 대로 보인다.
 */
export function isStillOpen(s: AiSuggestion, todos: readonly Todo[], todayKey: string): boolean {
  const todo = s.todoId ? todos.find((x) => x.id === s.todoId) : undefined;
  if (!todo) return true;
  if (todo.status === "done") return false;
  if (s.kind === "overdue") return (todo.dueDate ?? todo.dateKey) < todayKey;
  if (s.kind === "free_slot") return !todo.startTime;
  return true;
}

/** 추천한 시각이 지났는지. now 는 사용자 시간대의 지금(자정 기준 분). 서버는 지난 칸을 적용하지 않는다. */
export function slotPassed(s: AiSuggestion, now: number): boolean {
  if (!s.startTime) return false;
  const [h, m] = s.startTime.split(":").map(Number);
  return h * 60 + m < now;
}

/** "전부 오늘로"가 옮길 추천: 아직 적용하지 않은 놓친 할 일. */
export function missedToMove(items: readonly AiSuggestion[], applied: ReadonlySet<string>): AiSuggestion[] {
  return items.filter((s) => s.kind === "overdue" && !applied.has(s.id) && s.actions.some((a) => a.code === "to_today"));
}

/** "전부 오늘로" 묶음에서 되돌린 추천을 뺀다. */
export function dropUndone(moved: readonly string[], undone: ReadonlySet<string>): string[] {
  return moved.filter((id) => !undone.has(id));
}
