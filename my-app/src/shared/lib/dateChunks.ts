import { addDays, fromDateKey, toDateKey } from "./date";

/**
 * 흩어진 날짜들을 덮는 조회 구간. 한 구간은 maxDays 일 이하(서버 제한)이고, 날짜가 없는 긴 틈은 건너뛴다.
 */
export function dateChunks(dateKeys: string[], maxDays = 62): Array<{ from: string; to: string }> {
  const out: Array<{ from: string; to: string }> = [];
  let limit = "";
  for (const k of [...new Set(dateKeys.filter(Boolean))].sort()) {
    if (out.length > 0 && k <= limit) {
      out[out.length - 1].to = k;
      continue;
    }
    out.push({ from: k, to: k });
    limit = toDateKey(addDays(fromDateKey(k), maxDays - 1));
  }
  return out;
}
