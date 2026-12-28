/**
 * 메시지 toolCalls([{name, args, ok}]) → 화면에 보여 줄 줄.
 * 이름과 인자 모양은 백엔드 `app/ai/application/services/tools/` 기준.
 * args 는 모델이 만든 값이라 믿지 않고, 읽을 수 있는 것만 뽑는다(ID 는 내보내지 않는다).
 */
const TOOL_NAMES = [
  "list_todos", "search_todos", "list_events", "list_calendars", "list_commits", "list_folders", "list_tags",
  "list_topics", "read_topic", "list_notifications", "get_settings", "search_retros", "list_retros", "read_retro",
  "get_retro_template", "list_summaries", "read_summary", "ask_retro_questions",
  "propose_todos", "propose_moves", "propose_updates", "propose_deletes", "propose_retro_draft", "propose_retro_edit",
  "propose_retro_deletes", "propose_retro_push", "propose_folder_moves", "propose_summary", "propose_tag_renames",
  "propose_tag_deletes",
] as const;

export type AiToolName = (typeof TOOL_NAMES)[number];
export type ToolRetroType = "daily" | "weekly" | "monthly" | "yearly";

export type ToolSummaryType = "weekly" | "monthly" | "annual";

export interface ToolCallRow {
  /** null 이면 화면이 모르는 도구. */
  tool: AiToolName | null;
  range: [string, string] | null;
  date: string | null;
  retroType: ToolRetroType | null;
  query: string | null;
  /** AI 요약 제안의 기간 종류. */
  summaryType: ToolSummaryType | null;
  /** 제안 항목·질문 수. */
  count: number | null;
  failed: boolean;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

const dateOf = (v: unknown): string | null =>
  typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) ? v : null;

const retroTypeOf = (v: unknown): ToolRetroType | null =>
  v === "daily" || v === "weekly" || v === "monthly" || v === "yearly" ? v : null;

const summaryTypeOf = (v: unknown): ToolSummaryType | null =>
  v === "weekly" || v === "monthly" || v === "annual" ? v : null;

export const needsYear = (dateKey: string, thisYear: number): boolean => Number(dateKey.slice(0, 4)) !== thisYear;

export function describeToolCalls(toolCalls: unknown[]): ToolCallRow[] {
  const rows = new Map<string, ToolCallRow>();
  for (const call of toolCalls) {
    const { name, args, ok } = obj(call);
    const a = obj(args);
    const from = dateOf(a.from);
    const to = dateOf(a.to);
    const tool = TOOL_NAMES.find((n) => n === name) ?? null;
    const list = Array.isArray(a.items) ? a.items : Array.isArray(a.questions) ? a.questions : null;
    const row: ToolCallRow = {
      tool,
      range: from && to ? [from, to] : null,
      date: dateOf(a.date),
      // AI 요약의 type 은 요약 기간이지 회고 종류가 아니다.
      retroType: tool === "list_summaries" || tool === "propose_summary" ? null : retroTypeOf(a.type),
      query: typeof a.q === "string" && a.q.trim() ? a.q.trim() : null,
      count: list ? list.length : null,
      summaryType: tool === "propose_summary" ? summaryTypeOf(a.type) : null,
      failed: ok === false,
    };
    // 같은 호출만 합친다 — 보이는 글이 같아도 인자가 다르면 다른 일이다.
    rows.set(JSON.stringify([name, args, ok]), row);
  }
  return [...rows.values()];
}
