import { useTranslation, type TranslationKey } from "@/shared/lib/i18n";
import type { RetrospectiveType } from "@/entities/entry/model/types";
import { fromDateKey } from "@/shared/lib/date";
import { needsYear } from "../model/toolCalls";

const TYPE: Record<RetrospectiveType, TranslationKey> = {
  daily: "ai.proposal.retroType.daily",
  weekly: "ai.proposal.retroType.weekly",
  monthly: "ai.proposal.retroType.monthly",
  yearly: "ai.proposal.retroType.yearly",
};

/** 날짜와 회고 이름: "12월 21일", "12월 21일 일간 회고", "12월 15일 주 주간 회고", "2026년 12월 월간 회고". */
export function useRetroLabel({ yearIfNotThisYear = false } = {}) {
  const { t, locale } = useTranslation();
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, o).format(fromDateKey(d));
  const day = (d: string) =>
    fmt(d, {
      year: yearIfNotThisYear && needsYear(d, new Date().getFullYear()) ? "numeric" : undefined,
      month: "long",
      day: "numeric",
    });
  return {
    day,
    /** 좁은 목록용 "12/19". */
    short: (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`,
    retro: (d: string, type: RetrospectiveType) => {
      if (type === "daily") return t("ai.interview.title.daily", { date: day(d) });
      if (type === "weekly") return t("ai.interview.title.weekly", { date: day(d) });
      return `${fmt(d, type === "monthly" ? { year: "numeric", month: "long" } : { year: "numeric" })} ${t(TYPE[type])}`;
    },
  };
}
