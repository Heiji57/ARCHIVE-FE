import { useEffect, useMemo, useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { RECAP_SEED_TODOS } from "@/app/config/seed/recapSeed";
import type { JournalEntry } from "@/entities/entry/model/types";
import type { SummaryKind } from "@/entities/summary/model/types";
import type { Todo } from "@/entities/todo/model/types";
import { apiListEntries, apiListEntriesPaginated, apiListTodos } from "@/shared/api";
import { isLiveApi } from "@/shared/lib/serverFeatures";
import { useTodayKey } from "@/app/providers/useToday";
import { retroPeriod } from "../retroList";
import { buildRecapStats, type RecapStats } from "./recapStats";

export interface RecapData {
  /** loading: 아직 모름, failed: 숫자 없이 글로 된 장면만 보여 준다. */
  state: "loading" | "ready" | "failed";
  stats: RecapStats | null;
  /** 본문의 괄호 날짜("2026-10-28", "2026-10")가 가리키는 회고. */
  find: (ref: string) => JournalEntry | null;
}

/** 리캡 한 편에 필요한 숫자. 실제 모드는 그 기간을 서버에서 읽고, 데모·mock 은 화면 상태에서 센다. */
export function useRecapStats(entry: JournalEntry): RecapData {
  const { state, isDemo } = useArchiveApp();
  const today = useTodayKey();
  const live = isLiveApi();
  const kind = entry.retroType as SummaryKind;
  const { start, end } = retroPeriod(entry.retroType, entry.dateKey, entry.periodEnd);
  const key = `${kind}|${start}|${end}`;
  const [got, setGot] = useState<{ key: string; todos: Todo[]; entries: JournalEntry[]; failed: boolean } | null>(null);

  useEffect(() => {
    if (!live) return;
    let alive = true;
    Promise.all([
      apiListTodos({ from: start, to: end }),
      apiListEntries({ retroType: "daily", from: start, to: end }),
      // 하위 회고는 제목과 이어 읽기에만 쓴다. 못 읽어도 숫자는 보여 준다(서버는 기간이 겹치는 요약을 모두 준다).
      kind === "weekly"
        ? []
        : apiListEntriesPaginated({ retroType: kind === "monthly" ? "weekly" : "monthly", page: 1, size: 50, from: start, to: end })
            .then((r) => r.items)
            .catch((): JournalEntry[] => []),
    ])
      .then(([todos, daily, child]) => alive && setGot({ key, todos, entries: [...daily, ...child], failed: false }))
      .catch(() => alive && setGot({ key, todos: [], entries: [], failed: true }));
    return () => {
      alive = false;
    };
  }, [live, key, kind, start, end]);

  const src = useMemo(() => {
    if (live) return got?.key === key ? got : null;
    return { todos: isDemo ? [...state.todos, ...RECAP_SEED_TODOS] : state.todos, entries: state.entries, failed: false };
  }, [live, got, key, isDemo, state.todos, state.entries]);
  const weekStart = state.settings.weekStart;

  return useMemo<RecapData>(() => {
    if (!src) return { state: "loading", stats: null, find: () => null };
    if (src.failed) return { state: "failed", stats: null, find: () => null };
    const stats = buildRecapStats({ kind, start, end, today, weekStart, todos: src.todos, entries: src.entries });
    const find = (ref: string) => {
      const hit = (type: JournalEntry["retroType"], from: string) =>
        src.entries.find((e) => e.retroType === type && e.content.trim() && retroPeriod(type, e.dateKey).start === from) ?? null;
      if (ref.length === 7) return kind === "yearly" ? hit("monthly", `${ref}-01`) : null;
      return (kind === "monthly" ? hit("weekly", ref) : null) ?? hit("daily", ref);
    };
    return { state: "ready", stats, find };
  }, [src, kind, start, end, today, weekStart]);
}
