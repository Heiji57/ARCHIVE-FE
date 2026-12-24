import { useMemo } from "react";
import { useTodayKey } from "@/app/providers/useToday";
import { addDays, fromDateKey, toDateKey } from "@/shared/lib/date";
import { useTranslation, type TranslationKey } from "@/shared/lib/i18n";

/** 일정 제안의 날짜·시각·길이를 읽기 좋은 말로. */
export function useSlotText() {
  const { t, locale } = useTranslation();
  const todayKey = useTodayKey();
  const rel = useMemo(() => {
    const today = fromDateKey(todayKey);
    const m: Record<string, TranslationKey> = {
      [toDateKey(addDays(today, -1))]: "ai.day.yesterday",
      [todayKey]: "ai.day.today",
      [toDateKey(addDays(today, 1))]: "ai.day.tomorrow",
      [toDateKey(addDays(today, 2))]: "ai.day.after",
    };
    return m;
  }, [todayKey]);
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, o).format(fromDateKey(d));
  const dur = (m: number) => {
    const h = Math.floor(m / 60);
    const r = m % 60;
    return h && r ? t("ai.dur.hm", { h, m: r }) : h ? t("ai.dur.h", { h }) : t("ai.dur.m", { m: r });
  };
  return {
    rel,
    shortDay: (d: string) => fmt(d, { month: "numeric", day: "numeric", weekday: "short" }),
    dayName: (d: string) => (rel[d] ? t(rel[d]) : fmt(d, { weekday: "short" })),
    /** "내일", "12월 28일 월요일" */
    longDay: (d: string) => (rel[d] ? t(rel[d]) : fmt(d, { month: "long", day: "numeric", weekday: "long" })),
    /** "오후 2시", "오후 2:30" */
    clock: (m: number) =>
      new Intl.DateTimeFormat(locale, { hour: "numeric", ...(m % 60 ? { minute: "2-digit" } : {}) }).format(
        new Date(2000, 0, 1, Math.floor(m / 60), m % 60),
      ),
    dur,
  };
}
