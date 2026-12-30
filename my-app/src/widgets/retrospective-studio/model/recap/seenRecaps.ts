/** 확인한 리캡 기록(서버 uiPreferences.seenRecaps)과 회고를 켰을 때 저절로 뜰 리캡 고르기. */
import { isEmptySummary } from "@/entities/entry/lib/recapMarkdown";
import type { JournalEntry } from "@/entities/entry/model/types";
import { apiGetSettings } from "@/shared/api";
import { isLiveApi } from "@/shared/lib/serverFeatures";
import { addDays, fromDateKey, toDateKey } from "@/shared/lib/date";
import { retroPeriod } from "../retroList";

const MAX_SEEN = 120;
/** 끝난 지 이보다 오래된 기간은 저절로 뜨지 않는다. */
export const AUTO_DAYS = 31;

/** "w:2026-10-26". 요약을 다시 만들어도 같은 기간이면 같다. */
export const recapKey = (e: Pick<JournalEntry, "retroType" | "dateKey">): string => `${e.retroType[0]}:${retroPeriod(e.retroType, e.dateKey).start}`;

const dateOf = (key: string) => key.slice(2);

export function readSeen(ui: Record<string, unknown>): string[] {
  const v = ui.seenRecaps;
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

/** 서버의 지금 기록까지 합친 것. 오래 켜 둔 화면이 다른 기기의 기록을 모르거나 덮지 않게 한다. 못 읽으면 가진 것만. */
export async function latestSeen(ui: Record<string, unknown>): Promise<string[]> {
  const mine = readSeen(ui);
  if (!isLiveApi()) return mine;
  const server = await apiGetSettings().then((x) => readSeen(x.uiPreferences), () => []);
  return [...new Set([...server, ...mine])];
}

/** 기록이 가득 찼으면 가장 오래된 것과 같거나 앞선 기간은 이미 본 것으로 친다(넣어도 바로 밀려난다). */
export function isSeen(list: string[], key: string): boolean {
  if (list.includes(key)) return true;
  return list.length >= MAX_SEEN && dateOf(key) <= list.map(dateOf).reduce((a, b) => (a < b ? a : b));
}

export function addSeen(list: string[], key: string): string[] {
  return [...new Set([...list, key])].sort((a, b) => dateOf(a).localeCompare(dateOf(b)) || a.localeCompare(b)).slice(-MAX_SEEN);
}

const ORDER = ["yearly", "monthly", "weekly"] as const;

/** 아직 안 본, 다 만들어진, 최근에 끝난 회고 하나. 연간, 월간, 주간 순서이고 같은 종류면 최근 것. */
export function pickAutoRecap(entries: JournalEntry[], seen: string[], today: string): JournalEntry | null {
  const oldest = toDateKey(addDays(fromDateKey(today), -AUTO_DAYS));
  const ok = entries.filter((e) => {
    if (!e.isSummary || (e.status && e.status !== "completed") || isEmptySummary(e.content)) return false;
    const { end } = retroPeriod(e.retroType, e.dateKey, e.periodEnd);
    return end < today && end >= oldest;
  });
  for (const type of ORDER) {
    const latest = ok.filter((e) => e.retroType === type).sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0];
    if (latest && !isSeen(seen, recapKey(latest))) return latest;
  }
  return null;
}
