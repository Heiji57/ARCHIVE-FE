/**
 * AI 비서 API (api.yaml ai 태그) — 추천, 대화(SSE), 제안, 설정·기억·예약, 사용량.
 *
 * 보안(지시서 7장):
 *  - 응답의 AI 글은 화면에서 일반 텍스트나 기본 서식으로만 그린다 — 링크·이미지·HTML 없음(이 모듈은 문자열을 가공하지 않는다).
 *  - 제안 적용은 provenance.confirmRequired 면 사용자 확인 후 confirmUntrusted: true 로만 보낸다.
 *    409 AI_PROPOSAL_CONFIRM_REQUIRED 를 받아도 자동으로 true 를 붙여 재전송하지 않는다(호출측 다이얼로그).
 */
import { parseInterview, parseInterviewReply } from "@/entities/ai/lib/interview";
import {
  AI_PROPOSAL_KINDS,
  type AiAppliedItem,
  type AiConversation,
  type AiDismissReason,
  type AiMemory,
  type AiMessage,
  type AiMessageContext,
  type AiProposal,
  type AiProposalKind,
  type AiProvenanceSource,
  type AiRetroInterview,
  type AiSchedule,
  type AiScheduleRepeat,
  type AiSettings,
  type AiSuggestion,
  type AiSuggestionActionCode,
  type AiUsage,
} from "@/entities/ai/model/types";
import { request, streamSSE } from "./client";
import type { components } from "./schema";

type Schemas = components["schemas"];

// ─── 매핑 ───────────────────────────────────────────────────────────────────
function toSuggestion(api: Schemas["AiSuggestionResponse"]): AiSuggestion {
  return {
    id: api.id,
    kind: api.kind,
    todoId: api.todoId,
    title: api.title,
    reason: api.reason,
    reasonCode: api.reasonCode,
    learned: api.learned,
    slot: api.slot?.start && api.slot?.end ? { start: api.slot.start, end: api.slot.end } : null,
    actions: api.actions.map((a) => ({
      code: a.code,
      label: a.label,
      patch: (a.patch as Record<string, unknown> | undefined) ?? {},
    })),
    status: api.status,
  };
}

function toConversation(api: Schemas["AiConversationResponse"]): AiConversation {
  return { id: api.id, title: api.title, createdAt: api.createdAt, updatedAt: api.updatedAt ?? null };
}

function toMessage(api: Schemas["AiMessageResponse"]): AiMessage {
  return {
    id: api.id,
    role: api.role,
    content: api.content,
    toolCalls: Array.isArray(api.toolCalls) ? api.toolCalls : [],
    createdAt: api.createdAt,
    interview: parseInterview(api.interview),
    retroInterview: parseInterviewReply(api.retroInterview),
  };
}

const GITHUB_URL = "https://github.com/";

function toApplied(raw: unknown): Record<string, AiAppliedItem> | null {
  if (!raw || typeof raw !== "object") return null;
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).map(([key, v]) => {
      const r = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      const url = r["html_url"];
      const id = (k: string) => (typeof r[k] === "string" && r[k] ? r[k] : null);
      return [
        key,
        {
          htmlUrl: typeof url === "string" && url.startsWith(GITHUB_URL) ? url : null,
          summaryId: id("summary_id"),
          todoId: id("todo_id"),
          entryId: id("entry_id"),
        },
      ];
    }),
  );
}

/** AiProposalResponse → AiProposal. SSE `proposal` 이벤트 payload 도 같은 모양이다. 새 필드가 없는 옛 백엔드도 받는다. */
export function toProposal(api: Schemas["AiProposalResponse"]): AiProposal {
  const tainted = api.provenance?.tainted ?? false;
  return {
    id: api.id,
    provenance: {
      tainted,
      confirmRequired: api.provenance?.confirmRequired ?? tainted,
      sources: (api.provenance?.sources ?? []) as AiProvenanceSource[],
      flagged: api.provenance?.flagged ?? 0,
      unattended: api.provenance?.unattended ?? false,
    },
    kind: (AI_PROPOSAL_KINDS as readonly string[]).includes(api.kind) ? (api.kind as AiProposalKind) : null,
    summary: api.summary,
    status: api.status,
    conversationId: api.conversationId ?? null,
    items: api.items.map((it) => ({
      key: it.key,
      todoId: it.todoId ?? null,
      entryId: it.entryId ?? null,
      title: it.title,
      before: (it.before as Record<string, unknown> | null | undefined) ?? null,
      after: (it.after as Record<string, unknown> | null | undefined) ?? null,
      clash: it.clash ?? [],
      effects: it.effects ?? [],
      undoable: it.undoable ?? true,
    })),
    undoable: api.undoable ?? true,
    applied: toApplied(api.applied),
  };
}

function toSettings(api: Schemas["AiSettingsResponse"]): AiSettings {
  return {
    petEnabled: api.petEnabled,
    tools: {
      calendar: api.tools.calendar ?? true,
      todo: api.tools.todo ?? true,
      retro: api.tools.retro ?? true,
      github: api.tools.github ?? true,
    },
    confirmMode: api.confirmMode,
    answerLength: api.answerLength,
    deepSearch: api.deepSearch,
    memoryEnabled: api.memoryEnabled,
    retentionDays: api.retentionDays,
    learningEnabled: api.learningEnabled,
  };
}

function toSchedule(api: Schemas["AiScheduleResponse"]): AiSchedule {
  return {
    id: api.id,
    prompt: api.prompt,
    repeat: api.repeat,
    enabled: api.enabled,
    lastRunDate: api.lastRunDate ?? null,
    createdAt: api.createdAt,
  };
}

const enc = encodeURIComponent;

// ─── 추천 ───────────────────────────────────────────────────────────────────
/** GET /ai/suggestions?date=YYYY-MM-DD */
export async function apiListAiSuggestions(date: string): Promise<AiSuggestion[]> {
  const data = await request<Schemas["AiSuggestionResponse"][] | null>("/ai/suggestions", {
    query: { date },
  });
  return (data ?? []).map(toSuggestion);
}

/** POST /ai/suggestions/{id}/apply { actionCode } — 위치(actionIndex)가 아니라 code 로 적용한다. */
export async function apiApplyAiSuggestion(
  id: string,
  actionCode: AiSuggestionActionCode,
): Promise<{ suggestion: AiSuggestion; todoId: string }> {
  const res = await request<{
    suggestion: Schemas["AiSuggestionResponse"];
    todoId: string;
    undoToken: string;
  }>(`/ai/suggestions/${enc(id)}/apply`, { method: "POST", body: { actionCode } });
  return { suggestion: toSuggestion(res.suggestion), todoId: res.todoId };
}

/** 추천 여러 개에 같은 동작을 한 번에. 하나라도 실패하면 아무것도 바뀌지 않는다. */
export async function apiApplyAiSuggestions(
  ids: string[],
  actionCode: AiSuggestionActionCode,
): Promise<{ suggestions: AiSuggestion[]; todoIds: string[] }> {
  const res = await request<{ suggestions: Schemas["AiSuggestionResponse"][]; todoIds: string[] }>(
    "/ai/suggestions/apply-batch",
    { method: "POST", body: { suggestionIds: ids, actionCode } },
  );
  return { suggestions: res.suggestions.map(toSuggestion), todoIds: res.todoIds };
}

/** 묶음 되돌리기. 하나라도 그사이 고쳤으면 409 AI_SUGGESTION_STALE 이고 아무것도 바뀌지 않는다. */
export async function apiUndoAiSuggestions(ids: string[]): Promise<AiSuggestion[]> {
  const res = await request<{ suggestions: Schemas["AiSuggestionResponse"][] }>("/ai/suggestions/undo-batch", {
    method: "POST",
    body: { suggestionIds: ids },
  });
  return res.suggestions.map(toSuggestion);
}

/** 되돌리기. 적용 뒤 사용자가 그 할 일을 고쳤거나 지웠으면 409 AI_SUGGESTION_STALE(추천은 applied 로 남음). */
export async function apiUndoAiSuggestion(id: string): Promise<AiSuggestion> {
  const res = await request<Schemas["AiSuggestionResponse"]>(`/ai/suggestions/${enc(id)}/undo`, {
    method: "POST",
  });
  return toSuggestion(res);
}

export async function apiDismissAiSuggestion(
  id: string,
  reason?: AiDismissReason,
): Promise<AiSuggestion> {
  const res = await request<Schemas["AiSuggestionResponse"]>(`/ai/suggestions/${enc(id)}/dismiss`, {
    method: "POST",
    body: reason ? { reason } : {},
  });
  return toSuggestion(res);
}

export async function apiGetAiUsage(): Promise<AiUsage> {
  const res = await request<{
    day: { used?: number; limit?: number };
    month: { used?: number; limit?: number };
    learning: AiUsage["learning"];
  }>("/ai/usage");
  return {
    day: { used: res.day.used ?? 0, limit: res.day.limit ?? 0 },
    month: { used: res.month.used ?? 0, limit: res.month.limit ?? 0 },
    learning: res.learning,
  };
}

export async function apiClearAiLearning(): Promise<void> {
  await request<null>("/ai/learning", { method: "DELETE" });
}

// ─── 대화 ───────────────────────────────────────────────────────────────────
export async function apiListAiConversations(): Promise<AiConversation[]> {
  const data = await request<Schemas["AiConversationResponse"][] | null>("/ai/conversations");
  return (data ?? []).map(toConversation);
}

export async function apiCreateAiConversation(title?: string): Promise<AiConversation> {
  const res = await request<Schemas["AiConversationResponse"]>("/ai/conversations", {
    method: "POST",
    body: title ? { title } : {},
  });
  return toConversation(res);
}

export async function apiDeleteAiConversation(id: string): Promise<void> {
  await request<null>(`/ai/conversations/${enc(id)}`, { method: "DELETE" });
}

export async function apiListAiMessages(conversationId: string): Promise<AiMessage[]> {
  const data = await request<Schemas["AiMessageResponse"][] | null>(
    `/ai/conversations/${enc(conversationId)}/messages`,
  );
  return (data ?? []).map(toMessage);
}

/**
 * POST /ai/conversations/{id}/messages → 202. 반환 = 보낸 사용자 메시지(id 를 stream ?after= 에 쓴다).
 * 429 AI_USAGE_LIMIT_EXCEEDED(details[0] {scope, used, limit}) — 실패한 차례도 사용량 1회로 남는다.
 */
export async function apiSendAiMessage(
  conversationId: string,
  text: string,
  context?: AiMessageContext | null,
): Promise<AiMessage> {
  const res = await request<Schemas["AiMessageResponse"]>(
    `/ai/conversations/${enc(conversationId)}/messages`,
    { method: "POST", body: { text, ...(context ? { context } : {}) } },
  );
  return toMessage(res);
}

/** SSE 이벤트 (모두 replyTo 포함 — TIMEOUT 에는 없을 수 있음). */
export type AiStreamEvent =
  | { type: "step"; text: string; replyTo?: string }
  | { type: "delta"; text: string; replyTo?: string }
  | { type: "proposal"; proposal: AiProposal; replyTo?: string }
  | { type: "questions"; interview: AiRetroInterview; replyTo?: string }
  | { type: "done"; messageId: string; proposalIds: string[]; replyTo?: string }
  | { type: "error"; code: string; replyTo?: string };

export function parseStreamEvent(raw: unknown): AiStreamEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  const replyTo = typeof e.replyTo === "string" ? e.replyTo : undefined;
  switch (e.type) {
    case "step":
    case "delta":
      return { type: e.type, text: String(e.text ?? ""), replyTo };
    case "proposal":
      return e.proposal && typeof e.proposal === "object"
        ? {
            type: "proposal",
            proposal: toProposal(e.proposal as Schemas["AiProposalResponse"]),
            replyTo,
          }
        : null;
    case "questions": {
      // 모양이 틀리면 버린다 — 같은 질문이 글(delta)로도 오므로 글로만 보인다.
      const interview = parseInterview(e.interview);
      return interview ? { type: "questions", interview, replyTo } : null;
    }
    case "done":
      return {
        type: "done",
        messageId: String(e.messageId ?? ""),
        proposalIds: Array.isArray(e.proposalIds) ? e.proposalIds.map(String) : [],
        replyTo,
      };
    case "error":
      return { type: "error", code: String(e.code ?? "INTERNAL_ERROR"), replyTo };
    default:
      return null;
  }
}

/**
 * GET /ai/conversations/{id}/stream?after={보낸 메시지 id} 구독.
 * `after` 를 꼭 넘긴다 — 202 는 서버 커밋 전에 나가므로 없이 열면 이전 차례의 답으로 닫힐 수 있다.
 * replyTo 가 내가 보낸 메시지 id 와 다른 이벤트는 여기서 버린다(TIMEOUT 처럼 replyTo 가 없는 error 는 통과).
 * 반환 함수로 구독을 끊는다.
 */
export function streamAiTurn(
  conversationId: string,
  afterMessageId: string,
  handlers: {
    onEvent: (e: AiStreamEvent) => void;
    onClose?: () => void;
    onError?: (error: unknown) => void;
  },
): () => void {
  return streamSSE(
    `/ai/conversations/${enc(conversationId)}/stream?after=${enc(afterMessageId)}`,
    (raw) => {
      const ev = parseStreamEvent(raw);
      if (!ev) return;
      if (ev.replyTo !== undefined && ev.replyTo !== afterMessageId) return;
      if (ev.replyTo === undefined && ev.type !== "error") return;
      handlers.onEvent(ev);
    },
    handlers.onClose,
    handlers.onError,
  );
}

// ─── 제안 ───────────────────────────────────────────────────────────────────
export async function apiListConversationProposals(conversationId: string): Promise<AiProposal[]> {
  const data = await request<Schemas["AiProposalResponse"][] | null>(
    `/ai/conversations/${enc(conversationId)}/proposals`,
  );
  return (data ?? []).map(toProposal);
}

export async function apiGetAiProposal(id: string): Promise<AiProposal> {
  return toProposal(await request<Schemas["AiProposalResponse"]>(`/ai/proposals/${enc(id)}`));
}

/**
 * POST /ai/proposals/{id}/apply { itemKeys?, confirmUntrusted? }.
 * itemKeys 생략 = 전부. 하나라도 실패하면 전부 롤백.
 * confirmUntrusted 는 사용자가 경고 다이얼로그에서 확인했을 때만 true 로 넘긴다.
 */
export async function apiApplyAiProposal(
  id: string,
  opts: { itemKeys?: string[]; confirmUntrusted?: boolean } = {},
): Promise<AiProposal> {
  const body: { itemKeys?: string[]; confirmUntrusted?: boolean } = {};
  if (opts.itemKeys) body.itemKeys = opts.itemKeys;
  if (opts.confirmUntrusted === true) body.confirmUntrusted = true;
  return toProposal(
    await request<Schemas["AiProposalResponse"]>(`/ai/proposals/${enc(id)}/apply`, {
      method: "POST",
      body,
    }),
  );
}

/** 되돌리기. skipped = 적용 뒤 사용자가 고쳐서 되돌리지 않은 항목 key. */
export async function apiUndoAiProposal(
  id: string,
): Promise<{ proposal: AiProposal; skipped: string[] }> {
  const res = await request<{ proposal: Schemas["AiProposalResponse"]; skipped: string[] }>(
    `/ai/proposals/${enc(id)}/undo`,
    { method: "POST" },
  );
  return { proposal: toProposal(res.proposal), skipped: res.skipped ?? [] };
}

export async function apiDismissAiProposal(id: string): Promise<AiProposal> {
  return toProposal(
    await request<Schemas["AiProposalResponse"]>(`/ai/proposals/${enc(id)}/dismiss`, {
      method: "POST",
    }),
  );
}

// ─── 설정·기억·예약 ─────────────────────────────────────────────────────────
export async function apiGetAiSettings(): Promise<AiSettings> {
  return toSettings(await request<Schemas["AiSettingsResponse"]>("/ai/settings"));
}

/** PATCH /ai/settings — 보낸 필드만 바뀐다(PUT 아님). confirmMode 는 바꿀 수 없다. */
export async function apiPatchAiSettings(
  patch: Partial<Omit<AiSettings, "confirmMode">>,
): Promise<AiSettings> {
  return toSettings(
    await request<Schemas["AiSettingsResponse"]>("/ai/settings", { method: "PATCH", body: patch }),
  );
}

export async function apiListAiMemories(): Promise<AiMemory[]> {
  return (await request<Schemas["AiMemoryResponse"][] | null>("/ai/memories")) ?? [];
}

export async function apiCreateAiMemory(text: string): Promise<AiMemory> {
  return request<Schemas["AiMemoryResponse"]>("/ai/memories", { method: "POST", body: { text } });
}

export async function apiDeleteAiMemory(id: string): Promise<void> {
  await request<null>(`/ai/memories/${enc(id)}`, { method: "DELETE" });
}

export async function apiListAiSchedules(): Promise<AiSchedule[]> {
  const data = await request<Schemas["AiScheduleResponse"][] | null>("/ai/schedules");
  return (data ?? []).map(toSchedule);
}

export async function apiCreateAiSchedule(input: {
  prompt: string;
  repeat: AiScheduleRepeat;
  enabled?: boolean;
}): Promise<AiSchedule> {
  return toSchedule(
    await request<Schemas["AiScheduleResponse"]>("/ai/schedules", { method: "POST", body: input }),
  );
}

export async function apiUpdateAiSchedule(
  id: string,
  patch: { prompt?: string; repeat?: AiScheduleRepeat; enabled?: boolean },
): Promise<AiSchedule> {
  return toSchedule(
    await request<Schemas["AiScheduleResponse"]>(`/ai/schedules/${enc(id)}`, {
      method: "PATCH",
      body: patch,
    }),
  );
}

export async function apiDeleteAiSchedule(id: string): Promise<void> {
  await request<null>(`/ai/schedules/${enc(id)}`, { method: "DELETE" });
}
