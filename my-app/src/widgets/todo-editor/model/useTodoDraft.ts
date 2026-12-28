import { useState } from "react";
import { rebaseRecurrenceRule } from "@/entities/todo/lib/recurrence";
import type { RecurrenceRule, TaskStatus } from "@/entities/todo/model/types";
import type { TodoEditorDefaults } from "./useTodoEditor";

/** 새 할 일 창(3번)이 만드는 할 일. 추가를 누르기 전까지는 이 창 안에만 있다. */
export interface TodoDraft {
  title: string;
  dateKey: string;
  startTime: string | null;
  endTime: string | null;
  dueDate: string | null;
  /** 반복 규칙. 할 날짜가 첫 회차다. */
  rule: RecurrenceRule | null;
  tags: string[];
  status: TaskStatus;
  description: string;
  calendarId: string;
}

export function draftFromDefaults(
  defaults: Partial<TodoEditorDefaults>,
  today: string,
  calendarId: string,
): TodoDraft {
  return {
    title: "",
    dateKey: defaults.dateKey ?? today,
    startTime: defaults.startTime ?? null,
    endTime: defaults.startTime ? (defaults.endTime ?? null) : null,
    dueDate: null,
    rule: null,
    tags: [],
    status: "not-start",
    description: "",
    calendarId,
  };
}

/** 날짜를 옮기면: 마감일이나 반복 종료일보다 뒤면 그것을 지우고, "몇째 주" 반복은 새 날짜에 맞춘다. */
export function applyDraftPatch(draft: TodoDraft, patch: Partial<TodoDraft>): TodoDraft {
  const next = { ...draft, ...patch };
  if (next.dueDate && next.dueDate < next.dateKey) next.dueDate = null;
  if (next.rule && next.dateKey !== draft.dateKey) {
    const rule = rebaseRecurrenceRule(next.rule, next.dateKey);
    next.rule = rule.until && rule.until < next.dateKey ? { ...rule, until: null } : rule;
  }
  return next;
}

export function useTodoDraft(init: () => TodoDraft): [TodoDraft, (patch: Partial<TodoDraft>) => void] {
  const [draft, setDraft] = useState(init);
  return [draft, (patch) => setDraft((d) => applyDraftPatch(d, patch))];
}
