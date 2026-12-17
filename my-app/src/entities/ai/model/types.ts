/**
 * AI 비서 도메인 타입 (api.yaml ai 태그).
 * AI 가 쓴 글(답·제안 summary·항목 title·회고 초안·toolCalls)은 화면에서 일반 텍스트로만 그린다(지시서 7.1).
 */

// ─── 추천 (GET /ai/suggestions) ───────────────────────────────────────────────
export type AiSuggestionActionCode = "to_today" | "to_tomorrow" | "drop" | "schedule" | "mark_done";
export type AiSuggestionKind = "overdue" | "free_slot" | "commit_match";
export type AiSuggestionStatus = "shown" | "applied" | "dismissed";
export type AiDismissReason = "not_now" | "not_needed" | "wrong_time";

export interface AiSuggestionAction {
  /** 학습으로 순서가 바뀔 수 있다 — 위치가 아니라 code 로 적용한다. */
  code: AiSuggestionActionCode;
  label: string;
  /** 이 동작이 할 일에 적용할 변경(PATCH 본문 모양, 예: date_key). */
  patch: Record<string, unknown>;
}

export interface AiSuggestion {
  id: string;
  kind: AiSuggestionKind;
  todoId: string;
  title: string;
  reason: string;
  reasonCode: string;
  /** true 면 "내 패턴을 반영했어요" 표시 가능. */
  learned: boolean;
  slot: { start: string; end: string } | null;
  actions: AiSuggestionAction[];
  status: AiSuggestionStatus;
}

export interface AiUsage {
  day: { used: number; limit: number };
  month: { used: number; limit: number };
  learning: {
    enabled: boolean;
    ready: boolean;
    shown: number;
    applied: number;
    dismissed: number;
    undone: number;
    doneAfterApply: number;
    acceptRate: number | null;
    undoRate: number | null;
    doneAfterApplyRate: number | null;
  };
}

// ─── 대화 ───────────────────────────────────────────────────────────────────
export interface AiConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string | null;
}

export interface AiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** 도구 호출 기록(모양은 서버 정의 없음) — 일반 텍스트(JSON)로만 보여 준다. */
  toolCalls: unknown[];
  createdAt: string;
}

// ─── 제안 ───────────────────────────────────────────────────────────────────
export type AiProvenanceSource = "google_invite" | "github" | "ai_tainted" | "history";

export interface AiProvenance {
  /** 외부(다른 사람이 쓴) 데이터를 읽고 만든 제안 — 경고 + 적용 전 확인 필수. */
  tainted: boolean;
  sources: AiProvenanceSource[];
  /** 지시문처럼 보여 AI 에게 숨긴 내용 수. */
  flagged: number;
  /** 사람이 보지 않는 예약 실행에서 만든 제안. */
  unattended: boolean;
}

export interface AiProposalItem {
  key: string;
  todoId: string | null;
  title: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown>;
  /** 같은 시간에 이미 있는 할 일 id — 겹침 경고. */
  clash: string[];
}

export type AiProposalKind = "add" | "move" | "retro_draft";
export type AiProposalStatus = "pending" | "applied" | "dismissed" | "undone";

export interface AiProposal {
  id: string;
  provenance: AiProvenance;
  kind: AiProposalKind;
  summary: string;
  status: AiProposalStatus;
  conversationId: string | null;
  items: AiProposalItem[];
  /** 실제로 적용된 항목 key(서버 applied 의 키). 적용 전·없으면 null. */
  appliedKeys?: string[] | null;
}

// ─── 설정·기억·예약 ─────────────────────────────────────────────────────────
export interface AiSettings {
  petEnabled: boolean;
  tools: { calendar: boolean; todo: boolean; retro: boolean; github: boolean };
  confirmMode: "always";
  answerLength: "short" | "normal" | "detail";
  deepSearch: boolean;
  memoryEnabled: boolean;
  retentionDays: 0 | 30 | 90 | 365;
  learningEnabled: boolean;
}

export interface AiMemory {
  id: string;
  text: string;
  createdAt: string;
}

export interface AiScheduleRepeat {
  unit: "day" | "week";
  /** unit=week 필수 — 0(일)~6(토). */
  weekdays?: number[];
  /** HH:mm */
  at: string;
}

export interface AiSchedule {
  id: string;
  prompt: string;
  repeat: AiScheduleRepeat;
  enabled: boolean;
  lastRunDate: string | null;
  createdAt: string;
}
