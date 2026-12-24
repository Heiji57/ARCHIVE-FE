/**
 * AI 제안 미리보기 "앞뒤 일정 사이에 끼우기"(시안 3안) — 순수 계산.
 *
 * 새로 넣을(옮길) 일을 도착하는 날짜별로 묶고, 그날 이미 있는 일정 중 **바로 앞과 바로 뒤**만 곁들인다.
 *  - 같은 날 새 일이 여럿이면 시간순으로 한 줄기에 잇고, 사이에 있는 기존 일정은 한 번만 보인다.
 *  - 새 일 사이에 기존 일정이 없고 1시간 이상 비면 "N시간 빔" 한 줄.
 *  - 겹침: 서버가 준 clash 가 있거나, 그날 기존 일정과 시간이 겹치면.
 *  - 옮기기: 도착하는 날에 묶고 원래 날짜·시각은 `from` 으로만 남긴다(원래 날 앞뒤는 보이지 않음).
 *  - 시각이 없는 새 일(종일)은 그날 맨 위에, 앞뒤 없이.
 */
import type { AiProposal } from "@/entities/ai/model/types";
import type { Todo } from "@/entities/todo/model/types";

export interface SlotItem {
  key: string;
  title: string;
  date: string;
  /** 분(0~1440). 종일이면 null. */
  start: number | null;
  end: number | null;
  clash: boolean;
  /** 옮기기 원래 자리. */
  from: { date: string | null; time: string | null } | null;
  todoId: string | null;
}

export type SlotLine =
  | { kind: "ctx"; id: string; title: string; start: number; end: number }
  | { kind: "none"; side: "before" | "after" }
  | { kind: "gap"; minutes: number }
  | { kind: "new"; item: SlotItem };

export interface SlotDay {
  date: string;
  lines: SlotLine[];
  count: number;
  clash: boolean;
}

const str = (o: Record<string, unknown> | null | undefined, ...keys: string[]): string | null => {
  for (const k of keys) {
    const v = o?.[k];
    if (typeof v === "string" && v) return v;
  }
  return null;
};

/** "HH:MM" 또는 UTC ISO(…T…Z) → 이 기기 시각 기준 분. */
export function toMinutes(v: string | null): number | null {
  if (!v) return null;
  if (v.includes("T")) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.getHours() * 60 + d.getMinutes();
  }
  const m = /^(\d{1,2}):(\d{2})/.exec(v);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export const fmtMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** 제안 항목 → 날짜·시각을 읽은 항목. 일정에 끼워 넣는 추가·옮기기만 — 다른 종류는 날짜가 있어도 빈 목록. */
export function slotItems(p: AiProposal): SlotItem[] {
  if (p.kind !== "add" && p.kind !== "move") return [];
  const out: SlotItem[] = [];
  for (const it of p.items) {
    const date = str(it.after, "date_key", "dateKey");
    if (!date) continue;
    const start = toMinutes(str(it.after, "start_time", "startTime"));
    const endRaw = toMinutes(str(it.after, "end_time", "endTime"));
    const end = start === null ? null : endRaw !== null && endRaw > start ? endRaw : Math.min(1440, start + 60);
    const bDate = str(it.before, "date_key", "dateKey");
    const bStart = toMinutes(str(it.before, "start_time", "startTime"));
    out.push({
      key: it.key,
      title: it.title,
      date,
      start,
      end,
      clash: it.clash.length > 0,
      from: p.kind === "move" && it.before ? { date: bDate, time: bStart === null ? null : fmtMin(bStart) } : null,
      todoId: it.todoId ?? null,
    });
  }
  return out;
}

interface Existing {
  id: string;
  title: string;
  start: number;
  end: number;
}

function existingOn(todos: Todo[], date: string, skip: Set<string>): Existing[] {
  const out: Existing[] = [];
  for (const t of todos) {
    if (t.dateKey !== date || skip.has(t.id)) continue;
    if (t.dueDate && t.dueDate !== t.dateKey) continue; // 기간 할 일은 시간 칸에 없음
    const s = toMinutes(t.startTime ?? null);
    if (s === null) continue;
    const e = toMinutes(t.endTime ?? null);
    out.push({ id: t.id, title: t.title, start: s, end: e !== null && e > s ? e : Math.min(1440, s + 60) });
  }
  return out.sort((a, b) => a.start - b.start || a.end - b.end);
}

const GAP_MIN = 60;

/** 날짜별 끼우기 묶음. 날짜 오름차순. */
export function buildSlotDays(items: SlotItem[], todos: Todo[]): SlotDay[] {
  const skip = new Set(items.map((i) => i.todoId).filter((x): x is string => !!x));
  const byDate = new Map<string, SlotItem[]>();
  for (const it of items) byDate.set(it.date, [...(byDate.get(it.date) ?? []), it]);

  return [...byDate.keys()].sort().map((date) => {
    const ex = existingOn(todos, date, skip);
    const all = byDate.get(date)!;
    const allday = all.filter((i) => i.start === null);
    const timed = all.filter((i) => i.start !== null).sort((a, b) => a.start! - b.start!);
    const overlaps = (i: SlotItem) => ex.some((e) => e.start < i.end! && i.start! < e.end);
    const marked = (i: SlotItem): SlotItem => ({ ...i, clash: i.clash || (i.start !== null && overlaps(i)) });

    const lines: SlotLine[] = allday.map((i) => ({ kind: "new", item: marked(i) }));
    const shown = new Set<string>();
    const ctx = (e: Existing): SlotLine => {
      shown.add(e.id);
      return { kind: "ctx", id: e.id, title: e.title, start: e.start, end: e.end };
    };
    /** 새 일 i 의 앞: 시작이 i 이하인 기존 일정 중 가장 늦게 시작한 것. */
    const prevOf = (i: SlotItem) => [...ex].reverse().find((e) => e.start <= i.start!);
    /** 새 일 i 의 뒤: 시작이 i 보다 늦은 기존 일정 중 가장 먼저 시작한 것. */
    const nextOf = (i: SlotItem) => ex.find((e) => e.start > i.start!);

    timed.forEach((cur, k) => {
      if (k === 0) {
        const p = prevOf(cur);
        lines.push(p ? ctx(p) : { kind: "none", side: "before" });
      }
      lines.push({ kind: "new", item: marked(cur) });
      const nxt = timed[k + 1];
      const after = nextOf(cur);
      if (!nxt) {
        lines.push(after && !shown.has(after.id) ? ctx(after) : { kind: "none", side: "after" });
        return;
      }
      // 두 새 일 사이: 그 사이 기존 일정(앞 일의 뒤 / 다음 일의 앞)을 한 번씩만.
      let pushed = false;
      if (after && after.start < nxt.start! && !shown.has(after.id)) {
        lines.push(ctx(after));
        pushed = true;
      }
      const before = prevOf(nxt);
      if (before && before.start > cur.start! && !shown.has(before.id)) {
        lines.push(ctx(before));
        pushed = true;
      }
      if (!pushed) {
        const gap = nxt.start! - cur.end!;
        if (gap >= GAP_MIN) lines.push({ kind: "gap", minutes: gap });
      }
    });

    const news = lines.filter((l): l is Extract<SlotLine, { kind: "new" }> => l.kind === "new");
    return { date, lines, count: news.length, clash: news.some((l) => l.item.clash) };
  });
}

/**
 * 펼칠 날 고르기. 3일 이하는 모두 펼친다.
 * 4일 이상(또는 좁은 곳 limit)이면 겹침 있는 날을 먼저, 그다음 가까운 날 순으로 limit 개만.
 */
export function pickExpanded(days: SlotDay[], limit: number): Set<string> {
  if (days.length <= Math.max(limit, 3) && limit >= 2) return new Set(days.map((d) => d.date));
  const order = [...days.filter((d) => d.clash), ...days.filter((d) => !d.clash)];
  return new Set(order.slice(0, limit).map((d) => d.date));
}
