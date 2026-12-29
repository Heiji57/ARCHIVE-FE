/** 리캡에 나오는 숫자와 장면 순서. 할 일과 회고를 세기만 한다(서버 계산 없음). */
import { recapTitle, type RecapDoc } from "@/entities/entry/lib/recapMarkdown";
import type { JournalEntry } from "@/entities/entry/model/types";
import type { SummaryKind } from "@/entities/summary/model/types";
import { doneDateKey } from "@/entities/todo/lib/doneOn";
import type { Todo } from "@/entities/todo/model/types";
import { addDays, fromDateKey, startOfWeekFor, toDateKey, type WeekStartDay } from "@/shared/lib/date";
import { plainExcerpt, retroPeriod } from "../retroList";

/** 기간을 나눈 한 조각: 주간은 하루, 월간은 한 주, 연간은 한 달. */
export interface RecapUnitRange {
  key: string;
  /** 세는 범위(월간이면 그 달 안으로 자른 것). */
  from: string;
  to: string;
  /** 화면에 보이는 원래 범위(월간의 첫 주는 앞 달 날짜부터일 수 있다). */
  rangeStart: string;
  rangeEnd: string;
}

export interface RecapUnit extends RecapUnitRange {
  count: number;
  tasks: string[];
  title: string;
  /** 눌러서 읽을 회고: 그날 일간, 그 주 주간, 그달 월간. */
  entry: JournalEntry | null;
}

export interface RecapStats {
  units: RecapUnit[];
  total: number;
  /** 회고를 쓴 날 수. */
  written: number;
  days: Array<{ key: string; on: boolean }>;
  /** 가장 많이 끝낸 조각의 번호. 끝낸 일이 없으면 -1. */
  busiest: number;
  max: number;
}

const plus = (key: string, n: number) => toDateKey(addDays(fromDateKey(key), n));

const daysBetween = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let k = from; k <= to; k = plus(k, 1)) out.push(k);
  return out;
};

export function recapUnits(kind: SummaryKind, start: string, end: string, weekStart: WeekStartDay): RecapUnitRange[] {
  if (kind === "weekly") return daysBetween(start, end).map((k) => ({ key: k, from: k, to: k, rangeStart: k, rangeEnd: k }));
  if (kind === "yearly") {
    const y = start.slice(0, 4);
    return Array.from({ length: 12 }, (_, i) => {
      const key = `${y}-${String(i + 1).padStart(2, "0")}`;
      const from = `${key}-01`;
      const to = `${key}-${new Date(+y, i + 1, 0, 12).getDate()}`;
      return { key, from, to, rangeStart: from, rangeEnd: to };
    });
  }
  // 서버 weeks_owned_by_month 와 같은 규칙: 날이 더 많이(4일 이상) 든 달의 주.
  const month = start.slice(0, 7);
  const out: RecapUnitRange[] = [];
  for (let s = toDateKey(startOfWeekFor(fromDateKey(start), weekStart)); s <= end; s = plus(s, 7)) {
    if (plus(s, 3).slice(0, 7) !== month) continue;
    out.push({ key: s, from: s, to: plus(s, 6), rangeStart: s, rangeEnd: plus(s, 6) });
  }
  // 어느 주에도 들지 않은 달의 처음과 끝 며칠은 가까운 주에 더하고, 다른 달의 날은 세지 않는다.
  out[0].from = start;
  out[out.length - 1].to = end;
  return out;
}

const AUTO_TITLE = /^\d{4}-\d{2}-\d{2}\s/;

/** 내가 붙인 제목 → 첫 끝낸 일 → 회고 첫 글. */
function dayTitle(entry: JournalEntry | undefined, tasks: string[]): string {
  const own = entry?.title.trim() ?? "";
  if (own && !AUTO_TITLE.test(own)) return own;
  return tasks[0] ?? (entry ? plainExcerpt(entry.content, 40) : "");
}

const readable = (e: JournalEntry) => e.content.trim() !== "" && (!e.isSummary || !e.status || e.status === "completed");

export function buildRecapStats(input: {
  kind: SummaryKind;
  start: string;
  end: string;
  today: string;
  weekStart: WeekStartDay;
  todos: Todo[];
  entries: JournalEntry[];
}): RecapStats {
  const { kind, start, end, today, weekStart, todos, entries } = input;
  const until = end < today ? end : today;
  const tasksBy = new Map<string, string[]>();
  for (const t of todos) {
    const k = t.isVirtual ? null : doneDateKey(t);
    if (!k || k < start || k > until) continue;
    tasksBy.set(k, [...(tasksBy.get(k) ?? []), t.title]);
  }
  const ok = entries.filter(readable);
  const daily = new Map(ok.filter((e) => e.retroType === "daily" && e.dateKey >= start && e.dateKey <= until).map((e) => [e.dateKey, e]));
  const childType = kind === "monthly" ? "weekly" : "monthly";
  const child = ok.filter((e) => e.isSummary && e.retroType === childType).map((e) => ({ e, start: retroPeriod(e.retroType, e.dateKey).start }));
  // 주 시작 요일을 바꾸면 전에 만든 주간 회고의 시작일이 며칠 어긋난다. 그 주 안에서 시작한 회고면 그 주의 것이다.
  const childOf = (u: RecapUnitRange) => (child.find((c) => c.start === u.rangeStart) ?? child.find((c) => c.start > u.rangeStart && c.start <= u.rangeEnd))?.e ?? null;

  const units = recapUnits(kind, start, end, weekStart).map((u): RecapUnit => {
    const days = daysBetween(u.from, u.to);
    const tasks = days.flatMap((k) => tasksBy.get(k) ?? []);
    if (kind === "weekly") {
      const entry = daily.get(u.key);
      return { ...u, tasks, count: tasks.length, entry: entry ?? null, title: dayTitle(entry, tasks) };
    }
    const entry = childOf(u);
    let best = "";
    let bestN = -1;
    for (const k of days) {
      const own = tasksBy.get(k) ?? [];
      const title = dayTitle(daily.get(k), own);
      if (title && own.length >= bestN) {
        best = title;
        bestN = own.length;
      }
    }
    return { ...u, tasks, count: tasks.length, entry, title: (entry && recapTitle(entry.content)) || best };
  });

  const max = Math.max(0, ...units.map((u) => u.count));
  return {
    units,
    total: units.reduce((a, u) => a + u.count, 0),
    written: daily.size,
    days: daysBetween(start, until).map((key) => ({ key, on: daily.has(key) })),
    busiest: max ? units.map((u) => u.count).lastIndexOf(max) : -1,
    max,
  };
}

/** 본문의 괄호 날짜가 가리키는 그날 회고. 할 일로만 정리한 날이면 없다. */
export const findRef = (entries: JournalEntry[], ref: string): JournalEntry | null =>
  entries.find((e) => e.retroType === "daily" && e.dateKey === ref && e.content.trim()) ?? null;

export type SceneId = "title" | "done" | "busy" | "written" | "sentence" | `sec-${number}` | "final";
/** 장면으로 보여 줄 섹션 수. 나머지는 전체 읽기에만 나온다. */
export const MAX_SECTION_SCENES = 6;

/** 보여 줄 것이 있는 장면만 순서대로. */
export function sceneIds(doc: RecapDoc, stats: RecapStats | null): SceneId[] {
  const out: SceneId[] = ["title"];
  if (stats?.total) out.push("done", "busy");
  if (stats?.written) out.push("written");
  if (doc.sentence || stats?.units.some((u) => u.title)) out.push("sentence");
  doc.sections.slice(0, MAX_SECTION_SCENES).forEach((_, i) => out.push(`sec-${i}`));
  out.push("final");
  return out;
}
