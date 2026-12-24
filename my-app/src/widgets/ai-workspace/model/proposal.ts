/** 제안 카드의 순수 계산 — 종류별 문구, 경고 창 판단, 바뀌는 대상. */
import type { AiProposal, AiProposalItem, AiProposalKind } from "@/entities/ai/model/types";
import type { RetrospectiveType } from "@/entities/entry/model/types";
import type { TranslationKey } from "@/shared/lib/i18n";

type Obj = Record<string, unknown> | null | undefined;

export const strOf = (o: Obj, ...keys: string[]): string | null => {
  for (const k of keys) {
    const v = o?.[k];
    if (typeof v === "string" && v) return v;
  }
  return null;
};
export const numOf = (o: Obj, key: string): number | null => (typeof o?.[key] === "number" ? (o[key] as number) : null);

/** 실제로 적용된 항목. 적용 전이거나 결과가 없으면 모두. */
export function appliedItems(p: AiProposal): AiProposalItem[] {
  const applied = p.applied;
  return applied ? p.items.filter((i) => i.key in applied) : p.items;
}

/** 고르지 않은 항목인지. 확인 전에만 뜻이 있다. */
export const isOff = (key: string, body: { proposal: AiProposal; selected: Set<string> }) =>
  body.proposal.status === "pending" && !body.selected.has(key);

const isMerge = (i: AiProposalItem) => i.after?.["merge"] === true;

/** 다시 만들기(지금 요약이 사라짐)면 고친 글인지까지. 처음 만드는 것이면 null. */
export function regenerates(p: AiProposal): { edited: boolean } | null {
  const before = p.kind === "summary_generate" ? p.items[0]?.before : null;
  return before ? { edited: before["edited"] === true } : null;
}

// ─── 문구 ────────────────────────────────────────────────────────────────────

const APPLY: Record<Exclude<AiProposalKind, "tag_rename" | "summary_generate">, TranslationKey> = {
  add: "ai.act.add",
  move: "ai.act.move",
  todo_update: "ai.proposal.apply.todo_update",
  todo_delete: "ai.proposal.apply.trash",
  retro_draft: "ai.act.saveRetro",
  retro_edit: "ai.proposal.apply.retro_edit",
  folder_move: "ai.proposal.apply.folder_move",
  retro_push: "ai.proposal.apply.retro_push",
  retro_delete: "ai.proposal.apply.trash",
  tag_delete: "ai.proposal.apply.tag_delete",
};
const DONE: Record<Exclude<AiProposalKind, "tag_rename" | "summary_generate">, TranslationKey> = {
  add: "ai.act.applied.todos",
  move: "ai.act.applied.move",
  todo_update: "ai.proposal.done.todo_update",
  todo_delete: "ai.proposal.done.trash",
  retro_draft: "ai.act.applied.retro",
  retro_edit: "ai.proposal.done.retro_edit",
  folder_move: "ai.proposal.done.folder_move",
  retro_push: "ai.proposal.done.retro_push",
  retro_delete: "ai.proposal.done.trash",
  tag_delete: "ai.proposal.done.tag_delete",
};

/** 적용 버튼 문구. items = 고른 항목. 모르는 종류는 null(버튼을 두지 않는다). */
export function applyKey(p: AiProposal, items: AiProposalItem[]): TranslationKey | null {
  if (p.kind === null) return null;
  if (p.kind === "summary_generate") return regenerates(p) ? "ai.proposal.apply.summaryAgain" : "ai.proposal.apply.summary";
  // 이름 바꾸기와 합치기가 섞여 있으면 "바꾸기"로 — 합치기는 항목과 확인 창에서 따로 알린다.
  if (p.kind === "tag_rename")
    return items.length > 0 && items.every(isMerge) ? "ai.proposal.apply.tag_merge" : "ai.proposal.apply.tag_rename";
  return APPLY[p.kind];
}

/** 적용한 뒤 문구. 요약은 진행 상태가 대신하므로 null. */
export function doneKey(p: AiProposal): TranslationKey | null {
  if (p.kind === null || p.kind === "summary_generate") return null;
  if (p.kind === "tag_rename")
    return appliedItems(p).every(isMerge) ? "ai.proposal.done.tag_merge" : "ai.proposal.done.tag_rename";
  return DONE[p.kind];
}

export const isDangerKind = (kind: AiProposal["kind"]) =>
  kind === "todo_delete" || kind === "retro_delete" || kind === "tag_delete";

/** 요약 제안의 제목·안내 문구. */
export function summaryTexts(p: AiProposal): {
  title: "ai.summary.title" | "ai.summary.titleAgain";
  type: "weekly" | "monthly" | "annual";
  ongoing: boolean;
  remaining: number | null;
} {
  const after = p.items[0]?.after;
  const type = strOf(after, "summary_type");
  return {
    title: regenerates(p) ? "ai.summary.titleAgain" : "ai.summary.title",
    type: type === "monthly" || type === "annual" ? type : "weekly",
    ongoing: after?.["ongoing"] === true,
    remaining: numOf(after, "remaining"),
  };
}

/** 요약 기간 이름: 주간 "12월 7일 ~ 13일", 월간 "2026년 12월", 연간 "2026년". */
export function summaryRange(type: "weekly" | "monthly" | "annual", from: string, to: string, locale: string): string {
  const at = (k: string) => new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)));
  const fmt = (k: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, o).format(at(k));
  if (type === "annual") return fmt(from, { year: "numeric" });
  if (type === "monthly") return fmt(from, { year: "numeric", month: "long" });
  const end: Intl.DateTimeFormatOptions =
    from.slice(0, 7) === to.slice(0, 7) ? { day: "numeric" } : { month: "long", day: "numeric" };
  return `${fmt(from, { month: "long", day: "numeric" })} ~ ${fmt(to, end)}`;
}

// ─── 경고 창 ──────────────────────────────────────────────────────────────────

/**
 * 읽은 외부 데이터 안내. none: 표시 없음 / note: 카드 안 한 줄만 / confirm: 경고 상자 + 적용할 때 경고 창.
 * 서버가 준 confirmRequired 로만 정하고 sources 로 다시 판단하지 않는다.
 */
export function provenanceNotice(p: AiProposal): "none" | "note" | "confirm" {
  if (p.provenance.confirmRequired) return "confirm";
  return p.provenance.tainted ? "note" : "none";
}

/** 적용 전에 물을 것. 이유가 여럿이어도 창은 한 번만 띄운다. */
export interface ConfirmPlan {
  /** 외부 데이터 경고 — 이때만 확인 뒤 confirmUntrusted: true 를 보낸다. */
  untrusted: boolean;
  push: { repository: string; private: boolean | null } | null;
  merge: boolean;
  regenerate: { edited: boolean } | null;
}

/** items = 고른 항목. force = 서버가 409 로 확인을 요구함. 물을 것이 없으면 null(바로 적용). */
export function confirmPlan(p: AiProposal, items: AiProposalItem[], force = false): ConfirmPlan | null {
  const after = p.kind === "retro_push" ? items[0]?.after : null;
  const plan: ConfirmPlan = {
    untrusted: force || provenanceNotice(p) === "confirm",
    push:
      p.kind === "retro_push"
        ? {
            repository: strOf(after, "repository") ?? "",
            private: typeof after?.["private"] === "boolean" ? (after["private"] as boolean) : null,
          }
        : null,
    merge: p.kind === "tag_rename" && items.some(isMerge),
    regenerate: regenerates(p),
  };
  return plan.untrusted || plan.push || plan.merge || plan.regenerate ? plan : null;
}

// ─── 바뀌는 대상 ───────────────────────────────────────────────────────────────

/** 적용·되돌리기로 바뀌었을 수 있는 날짜와 할 일. */
export function affectedTodos(items: AiProposalItem[]): { dateKeys: string[]; todoIds: string[] } {
  const dates = items.flatMap((i) => [strOf(i.before, "date_key", "dateKey"), strOf(i.after, "date_key", "dateKey")]);
  return {
    dateKeys: [...new Set(dates.filter((d): d is string => !!d))],
    todoIds: [...new Set(items.map((i) => i.todoId).filter((x): x is string => !!x))],
  };
}

const RETRO_TYPES: readonly string[] = ["daily", "weekly", "monthly", "yearly"] satisfies RetrospectiveType[];
export function retroTypeOf(o: Obj): RetrospectiveType {
  const v = strOf(o, "retro_type");
  return v && RETRO_TYPES.includes(v) ? (v as RetrospectiveType) : "daily";
}

/** 바뀌는 회고의 날짜·종류. */
export function affectedRetros(items: AiProposalItem[]): Array<{ dateKey: string; retroType: RetrospectiveType }> {
  return items.flatMap((i) => {
    const o = i.after ?? i.before;
    const dateKey = strOf(o, "date_key");
    return dateKey ? [{ dateKey, retroType: retroTypeOf(o) }] : [];
  });
}

/**
 * 적용·되돌리기 전에 저장을 먼저 끝내야 하는 할 일·회고 id. 새로 만든 것(add·retro_draft)의 id 는
 * 항목에 없고 적용 결과에만 있다. 태그는 어느 할 일인지 제안에 없으므로 부르는 쪽이 더한다.
 */
export function settleIds(p: AiProposal, items: AiProposalItem[]): { todoIds: string[]; entryIds: string[] } {
  const ids = (list: Array<string | null | undefined>) => [...new Set(list.filter((x): x is string => !!x))];
  return {
    todoIds: ids(items.flatMap((i) => [i.todoId, p.applied?.[i.key]?.todoId])),
    entryIds: ids(
      items.flatMap((i) => [
        i.entryId,
        p.applied?.[i.key]?.entryId,
        p.kind === "summary_generate" ? strOf(i.before, "summary_id") : null,
      ]),
    ),
  };
}

/** 태그 변화: 뺀 것, 더한 것, 그대로인 것. */
export function tagChange(before: unknown, after: unknown): { removed: string[]; added: string[]; kept: string[] } {
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const b = list(before);
  const a = list(after);
  return { removed: b.filter((x) => !a.includes(x)), added: a.filter((x) => !b.includes(x)), kept: a.filter((x) => b.includes(x)) };
}
