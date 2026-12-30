import type { AiSuggestionKind } from "@/entities/ai/model/types";

/**
 * 추천 한 건(화면 모양). 데모는 아래 DEMO_SUGGESTIONS, 실제 모드는 GET /ai/suggestions 를 이 모양으로 바꾼다
 * (suggestionView.ts). 서버 추천은 learned(내 패턴 반영)와 status 를 더 준다.
 */
export interface AiSuggestion {
  id: string;
  learned?: boolean;
  kind: AiSuggestionKind;
  todoId: string | null;
  title: string;
  reason: string;
  dateKey: string;
  startTime: string | null;
  endTime: string | null;
  actions: Array<{ code: string; label: string; patch: Partial<{ dateKey: string; startTime: string; endTime: string }> }>;
}

/** 데모의 오늘은 2026-11-03(화) 오후 2시 20분(app/config/demo.ts). */
const DAY = "2026-11-03";
const move = [
  { code: "to_today", label: "오늘로", patch: { dateKey: DAY } },
  { code: "to_tomorrow", label: "내일로", patch: { dateKey: "2026-11-04" } },
];

export const DEMO_SUGGESTIONS: readonly AiSuggestion[] = [
  {
    id: "sug-1",
    kind: "overdue",
    todoId: "t8",
    title: "BE 요청 문서 초안",
    reason: "11/2에 놓쳤어요. 평소 5시쯤 하던 일이에요.",
    learned: true,
    dateKey: DAY,
    startTime: "17:00",
    endTime: "18:00",
    actions: [{ code: "schedule", label: "17:00~18:00에 넣기", patch: {} }, ...move],
  },
  {
    id: "sug-2",
    kind: "overdue",
    todoId: null,
    title: "디자인 리뷰 피드백 반영",
    reason: "10/31에 놓쳤어요.",
    dateKey: DAY,
    startTime: null,
    endTime: null,
    actions: move,
  },
  {
    id: "sug-3",
    kind: "habit",
    todoId: null,
    title: "저녁 러닝",
    reason: "화요일 이 시간에 자주 하던 일이에요.",
    learned: true,
    dateKey: DAY,
    startTime: "19:30",
    endTime: "20:15",
    actions: [{ code: "add", label: "19:30에 넣기", patch: { dateKey: DAY, startTime: "19:30", endTime: "20:15" } }],
  },
  {
    id: "sug-4",
    kind: "commit_match",
    todoId: null,
    title: "API 연동 테스트",
    reason: "오늘 커밋 'fix: api timeout'과 연관 있어요.",
    dateKey: DAY,
    startTime: null,
    endTime: null,
    actions: [{ code: "mark_done", label: "끝낸 것으로", patch: {} }],
  },
];
