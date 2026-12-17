import { useMemo, useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useTodayKey } from "@/app/providers/useToday";
import type { AiProposal } from "@/entities/ai/model/types";
import { addDays, fromDateKey, toDateKey } from "@/shared/lib/date";
import { useTranslation, type TranslationKey } from "@/shared/lib/i18n";
import { buildSlotDays, fmtMin, pickExpanded, slotItems, type SlotDay, type SlotLine } from "../model/slots";
import { PlainText } from "./PlainText";
import "./slots.css";

/**
 * AI 제안 미리보기 — "앞뒤 일정 사이에 끼우기"(시안 3안). 계산은 model/slots.ts.
 *  - AI 탭: 3일 이하는 모두 펼치고, 4일 이상이면 위에 날짜 알약 + 겹친 날·가까운 날 2개만 펼치고 나머지는 한 줄로 접는다.
 *  - 빗금이 카드(compact): 첫날(겹친 날이 있으면 그날)만 펼친다.
 * 넣음/뺌은 여러 항목이 있고 아직 확인 전일 때만.
 */
export function SlotList({
  proposal,
  selected,
  toggleable,
  busy,
  onToggle,
  compact = false,
}: {
  proposal: AiProposal;
  selected: Set<string>;
  toggleable: boolean;
  busy: boolean;
  onToggle: (key: string) => void;
  compact?: boolean;
}) {
  const { t, locale } = useTranslation();
  const { state } = useArchiveApp();
  const todayKey = useTodayKey();
  const [showAll, setShowAll] = useState(false);
  const pending = proposal.status === "pending";
  const isMove = proposal.kind === "move";

  // 확인 전에만 앞뒤 일정·겹침을 계산한다. 적용한 뒤에는 만든 할 일이 목록에 들어와 자기 자신과 겹쳐 보이므로
  // 새 일만 보인다(되돌림·안 함도 같음).
  const days = useMemo(
    () =>
      pending
        ? buildSlotDays(slotItems(proposal), state.todos)
        : buildSlotDays(slotItems(proposal).map((i) => ({ ...i, clash: false })), []).map((d) => ({
            ...d,
            lines: d.lines.filter((l) => l.kind === "new" || l.kind === "gap"),
          })),
    [proposal, state.todos, pending],
  );
  const expanded = useMemo(
    () => (showAll ? new Set(days.map((d) => d.date)) : pickExpanded(days, compact ? 1 : 2)),
    [days, showAll, compact],
  );
  const folded = days.filter((d) => !expanded.has(d.date));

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
  const shortDay = (d: string) => fmt(d, { month: "numeric", day: "numeric", weekday: "short" });
  const dayName = (d: string) => (rel[d] ? t(rel[d]) : fmt(d, { weekday: "short" }));
  const dur = (m: number) => {
    const h = Math.floor(m / 60);
    const r = m % 60;
    return h && r ? t("ai.dur.hm", { h, m: r }) : h ? t("ai.dur.h", { h }) : t("ai.dur.m", { m: r });
  };
  const fromText = (f: { date: string | null; time: string | null }) =>
    [f.date ? (rel[f.date] ? t(rel[f.date]) : shortDay(f.date)) : null, f.time].filter(Boolean).join(" ");

  const line = (l: SlotLine, i: number) => {
    if (l.kind === "ctx")
      return (
        <div key={`c${l.id}`} className="sl-ctx">
          <span className="sl-t">
            {fmtMin(l.start)} – {fmtMin(l.end)}
          </span>
          <span className="sl-n">{l.title}</span>
        </div>
      );
    if (l.kind === "none")
      return (
        <div key={`n${l.side}${i}`} className="sl-ctx">
          <span className="sl-t" />
          <span className="sl-n">{t(l.side === "before" ? "ai.slot.noBefore" : "ai.slot.noAfter")}</span>
        </div>
      );
    if (l.kind === "gap")
      return (
        <div key={`g${i}`} className="sl-gap">
          {t("ai.slot.gap", { d: dur(l.minutes) })}
        </div>
      );
    const it = l.item;
    const on = !pending || selected.has(it.key);
    return (
      <div key={`i${it.key}`} className="sl-new" data-clash={it.clash || undefined} data-off={on ? undefined : ""}>
        <span className="sl-t">
          {it.start === null ? t("ai.slot.allday") : `${fmtMin(it.start)} – ${fmtMin(it.end!)}`}
        </span>
        <span className="sl-body">
          <PlainText text={it.title} className="sl-title" />
          {it.from ? <span className="sl-from">{fromText(it.from)}</span> : null}
        </span>
        {it.clash && on ? <span className="sl-clash">{t("ai.slot.clash")}</span> : null}
        {toggleable ? (
          <button
            type="button"
            className="sl-tg"
            aria-pressed={on}
            disabled={busy}
            aria-label={t(on ? "ai.result.toggle.exclude" : "ai.result.toggle.include", { title: it.title })}
            onClick={() => onToggle(it.key)}
          >
            {on ? t("ai.result.in") : t("ai.result.out")}
          </button>
        ) : null}
      </div>
    );
  };

  const dayBlock = (d: SlotDay) => (
    <section key={d.date} className="sl-day" aria-label={shortDay(d.date)}>
      <div className="sl-dh">
        <b>{dayName(d.date)}</b>
        <small>{shortDay(d.date)}</small>
        <span className="sl-cnt">{t(isMove ? "ai.slot.moved" : "ai.slot.count", { n: d.count })}</span>
      </div>
      <div className="sl-sw">{d.lines.map(line)}</div>
    </section>
  );

  if (days.length === 0) return null;
  const foldedCount = folded.reduce((a, d) => a + d.count, 0);
  const foldedClash = folded.filter((d) => d.clash).length;

  return (
    <div className="sl" data-compact={compact || undefined}>
      {days.length >= 4 && !compact ? (
        <div className="sl-sum">
          {days.map((d) => (
            <span key={d.date} data-on={expanded.has(d.date) || undefined}>
              {shortDay(d.date)} · {d.count}
              {d.clash ? <i aria-label={t("ai.slot.clash")} /> : null}
            </span>
          ))}
        </div>
      ) : null}
      {days.filter((d) => expanded.has(d.date)).map(dayBlock)}
      {folded.length > 0 ? (
        <>
          <button type="button" className="sl-fold" onClick={() => setShowAll(true)} aria-label={t("ai.slot.expand")}>
            <span className="sl-chev" aria-hidden="true">
              ›
            </span>
            <span className="sl-fold-d">{folded.map((d) => shortDay(d.date)).join(" · ")}</span>
            <small>
              {t("ai.slot.folded", { n: foldedCount })}, {foldedClash ? t("ai.slot.foldClash", { n: foldedClash }) : t("ai.slot.foldNone")}
            </small>
            <span className="sl-dots" aria-hidden="true">
              {folded.map((d) => (
                <i key={d.date} data-clash={d.clash || undefined} />
              ))}
            </span>
          </button>
          {pending ? <p className="sl-note">{t("ai.slot.foldNote")}</p> : null}
        </>
      ) : null}
    </div>
  );
}
