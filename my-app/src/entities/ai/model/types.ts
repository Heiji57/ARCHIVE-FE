/**
 * AI 비서 도메인 타입 (api.yaml ai 태그).
 * AI 가 쓴 글(답·제안 summary·항목 title·회고 초안·toolCalls)은 링크·이미지·HTML 을 만들지 않고 그린다(지시서 7.1).
 * 답·summary·회고 본문은 기본 서식만(BasicMarkdown), 나머지는 일반 텍스트(PlainText).
 */

// ─── 추천 (GET /ai/suggestions) ───────────────────────────────────────────────
export type AiSuggestionActionCode = "to_today" | "to_tomorrow" | "drop" | "schedule" | "mark_done" | "add";
export type AiSuggestionKind = "overdue" | "free_slot" | "commit_match" | "habit";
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
  /** 습관 추천(habit)은 적용해야 할 일이 생긴다 — 그 전에는 null. */
  todoId: string | null;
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
  /** 도구 호출 기록 [{name, args, ok}]. args 는 모델이 만든 값 — model/toolCalls 가 걸러서 보여 준다. */
  toolCalls: unknown[];
  createdAt: string;
  /** assistant 메시지가 회고 질문이면 그 질문 묶음. 옛 백엔드·일반 답은 null. */
  interview: AiRetroInterview | null;
  /** user 메시지가 회고 질문에 보낸 대답이면 그 대답. 아니면 null. */
  retroInterview: AiRetroInterviewReply | null;
}

// ─── 회고 인터뷰 ─────────────────────────────────────────────────────────────
export type AiInterviewRetroType = "daily" | "weekly";

/** 이번에 쓸(고칠) 회고. 질문이 없는 회고도 있다. 주간의 date 는 그 주의 시작일. */
export interface AiInterviewRetro {
  date: string;
  type: AiInterviewRetroType;
  mode: "create" | "edit";
}

export interface AiInterviewQuestion {
  id: string;
  date: string;
  type: AiInterviewRetroType;
  section: string;
  question: string;
  /** scale 은 1~5 정수. */
  kind: "text" | "choice" | "scale";
  options: string[];
}

export interface AiRetroInterview {
  id: string;
  round: number;
  retros: AiInterviewRetro[];
  questions: AiInterviewQuestion[];
}

/** 질문 id → 대답. 답하지 않은 질문은 키가 없다. */
export type AiInterviewAnswers = Record<string, string | number>;

export interface AiRetroInterviewReply {
  id: string;
  answers: AiInterviewAnswers;
  skip: boolean;
}

/** 메시지를 보낼 때 같이 싣는 화면 맥락(서버가 읽는 것은 retroInterview 뿐). */
export interface AiMessageContext {
  retroInterview?: AiRetroInterviewReply;
}

// ─── 제안 ───────────────────────────────────────────────────────────────────
export type AiProvenanceSource =
  | "google_invite"
  | "github"
  | "ai_commit"
  | "ai_tainted"
  | "ai_derived"
  | "notification"
  | "history";

export interface AiProvenance {
  /** 외부(다른 사람이 쓴) 데이터를 읽고 만든 제안. */
  tainted: boolean;
  /**
   * 적용 전에 경고 창으로 확인받아야 하는지. 창을 띄울지는 이 값으로만 정한다(sources 로 다시 판단하지 않음).
   * 옛 백엔드에는 없어 tainted 로 대신한다(shared/api/ai.ts).
   */
  confirmRequired: boolean;
  sources: AiProvenanceSource[];
  /** 지시문처럼 보여 AI 에게 숨긴 내용 수. */
  flagged: number;
  /** 사람이 보지 않는 예약 실행에서 만든 제안. */
  unattended: boolean;
}

export interface AiProposalItem {
  key: string;
  todoId: string | null;
  /** 대상 회고 — retro_edit·retro_delete·retro_push·folder_move 에만. */
  entryId: string | null;
  title: string;
  /** 모양은 kind 마다 다르다(키는 snake_case, 시각은 UTC ISO). 새로 만드는 것은 null. */
  before: Record<string, unknown> | null;
  /** 지우는 제안(todo_delete·retro_delete·tag_delete)은 null. */
  after: Record<string, unknown> | null;
  /** 같은 시간에 이미 있는 할 일 id — 겹침 경고. */
  clash: string[];
  /** google_calendar: 연결된 Google 일정도 함께 바뀌거나 지워진다. */
  effects: string[];
  undoable: boolean;
}

export const AI_PROPOSAL_KINDS = [
  "add",
  "move",
  "todo_update",
  "todo_delete",
  "retro_draft",
  "retro_edit",
  "tag_rename",
  "folder_move",
  "retro_push",
  "retro_delete",
  "tag_delete",
  "summary_generate",
] as const;
export type AiProposalKind = (typeof AI_PROPOSAL_KINDS)[number];
export type AiProposalStatus = "pending" | "applied" | "dismissed" | "undone";

/** 항목별 적용 결과에서 화면이 쓰는 값만. */
export interface AiAppliedItem {
  /** GitHub 로 보낸 파일 주소. https://github.com/ 로 시작하지 않으면 null(링크로 만들지 않는다). */
  htmlUrl: string | null;
  /** 만들기 시작한 요약 id(summary_generate). */
  summaryId: string | null;
  /** 만들거나 고친 할 일 id(add 등). */
  todoId: string | null;
  /** 만들거나 고친 회고 id(retro_draft·retro_edit 등). */
  entryId: string | null;
}

export interface AiProposal {
  id: string;
  provenance: AiProvenance;
  /** 이 화면이 모르는 새 종류면 null — "추가" 로 보여 주지 않고 새로고침을 안내한다. */
  kind: AiProposalKind | null;
  summary: string;
  status: AiProposalStatus;
  conversationId: string | null;
  items: AiProposalItem[];
  /** 되돌릴 수 있는 항목이 있는지(적용 뒤에는 적용한 항목 기준). */
  undoable: boolean;
  /** 실제로 적용된 항목의 결과(키 = 항목 key). 적용 전·없으면 null. */
  applied: Record<string, AiAppliedItem> | null;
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
