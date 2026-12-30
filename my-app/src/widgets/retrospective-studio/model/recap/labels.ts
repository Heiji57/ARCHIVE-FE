import type { Locale } from "@/app/model/settings";
import type { SummaryKind } from "@/entities/summary/model/types";
import { fromDateKey, LOCALE_TAG } from "@/shared/lib/date";
import type { TranslateFn } from "@/shared/lib/i18n";
import { monthName, weekdayLong } from "../format";
import { retroPeriod, summaryWeekNo } from "../retroList";
import type { RecapUnitRange } from "./recapStats";

const md = (k: string) => `${+k.slice(5, 7)}/${+k.slice(8, 10)}`;

export interface UnitLabel {
  /** 글자 장면과 목록의 짧은 이름: 월, 1주, 1월 */
  short: string;
  /** 문장에 넣는 이름: 월요일, 1주차, 1월 */
  long: string;
  /** 시트 제목: 10월 30일 금요일, 1주차 9/28 – 10/4, 2025년 1월 */
  full: string;
}

/** 조각 이름. 주 시작을 바꾼 직후처럼 7일이 넘는 주는 요일이 겹치므로 날짜를 쓴다. */
export function unitLabel(t: TranslateFn, locale: Locale, kind: SummaryKind, units: RecapUnitRange[], i: number): UnitLabel {
  const u = units[i];
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE_TAG[locale] ?? "en", o).format(fromDateKey(u.from));
  if (kind === "weekly") {
    const full = fmt({ month: "long", day: "numeric", weekday: "long" });
    return units.length > 7 ? { short: md(u.key), long: md(u.key), full } : { short: fmt({ weekday: "short" }), long: weekdayLong(locale, u.key), full };
  }
  if (kind === "monthly") {
    const long = t("retro.rc.unit.week", { n: i + 1 });
    return { short: t("retro.rc.unit.weekShort", { n: i + 1 }), long, full: `${long} ${md(u.rangeStart)} – ${md(u.rangeEnd)}` };
  }
  return { short: fmt({ month: "short" }), long: fmt({ month: "long" }), full: fmt({ year: "numeric", month: "long" }) };
}

/** 제목 장면의 큰 글자 줄. */
export function bigTitle(t: TranslateFn, locale: Locale, kind: SummaryKind, dateKey: string): string[] {
  const { start } = retroPeriod(kind, dateKey);
  const w = summaryWeekNo(dateKey);
  const m = kind === "weekly" ? w.month : +start.slice(5, 7);
  return t(`retro.rc.big.${kind}`, { y: start.slice(0, 4), m, n: w.week, monthName: monthName(locale, m) }).split("\n");
}

/** 본문 괄호 날짜: "10/30" 또는 "10월". */
export const refLabel = (locale: Locale, ref: string) => (ref.length === 7 ? monthName(locale, +ref.slice(5, 7)) : md(ref));
