import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { JournalEntry } from "@/entities/entry/model/types";
import type { SummaryKind } from "@/entities/summary/model/types";
import { useTranslation } from "@/shared/lib/i18n";
import { glyphWidths } from "../../model/recap/glyphs";
import type { UnitLabel } from "../../model/recap/labels";
import type { RecapStats } from "../../model/recap/recapStats";

/** 고른 글자의 폭(시안 단위). 나머지는 남은 폭을 끝낸 일만큼 나눠 갖는다. */
const BIG: Record<SummaryKind, number> = { weekly: 315, monthly: 290, yearly: 250 };
const MAX_LINES = 4;
/** 가장 작은 글자 크기(my-app/CLAUDE.md 10절). */
const MIN_PX = 12;

/** 가장 바빴던 날: 요일(주, 달) 글자가 끝낸 일만큼 커지고, 누르면 그날로 바뀐다. */
export function BusyScene({ kind, stats, labels, delay, still, onOpen }: { kind: SummaryKind; stats: RecapStats; labels: UnitLabel[]; delay: number; still: boolean; onOpen: (e: JournalEntry, i: number) => void }) {
  const { t } = useTranslation();
  const [sel, setSel] = useState(still ? stats.busiest : -1);
  const box = useRef<HTMLDivElement>(null);
  const n = stats.units.length;
  const perRow = kind === "yearly" ? 6 : n > 7 ? Math.ceil(n / 2) : n;
  const rows = Array.from({ length: Math.ceil(n / perRow) }, (_, r) => stats.units.slice(r * perRow, r * perRow + perRow).map((_, i) => r * perRow + i));
  // "Mon" 처럼 긴 요일은 한 줄에 다 넣으면 나머지가 읽을 수 없게 작아져 차이를 줄인다.
  const long = kind === "weekly" && labels.some((l) => l.short.length > 2);
  const big = long ? 220 : rows.length > 1 ? BIG.yearly : BIG[kind];
  const shape = labels.map((l) => l.short).join("|");

  // 다 들어온 뒤 가장 바빴던 날이 부풀어 오른다. 그 전에 다른 날을 눌렀으면 그대로 둔다.
  useEffect(() => {
    if (still) return;
    const id = window.setTimeout(() => setSel((x) => (x < 0 ? stats.busiest : x)), delay + 950);
    return () => window.clearTimeout(id);
  }, [still, delay, stats.busiest]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let alive = true;
    const apply = () => {
      if (!alive) return;
      [...el.children].forEach((row, r) => {
        const btns = [...row.children] as HTMLElement[];
        const ids = rows[r];
        // 글자 폭은 크기에 비례하므로 숨은 100px 글자를 재서 나눈다.
        const em = btns.map((b) => (b.querySelector("[data-m]") as HTMLElement).offsetWidth / 100 || 1);
        const unit = el.clientWidth / 520 || 1;
        const w = glyphWidths(
          ids.map((i) => (sel < 0 ? 0 : stats.units[i].count)),
          ids.indexOf(sel),
          big,
          sel < 0 ? 0 : stats.max,
          long ? 1.2 : undefined,
          em.map((m) => (m * MIN_PX) / unit),
        );
        btns.forEach((b, i) => {
          b.style.fontSize = `calc(${w[i] / em[i]} * var(--u))`;
        });
      });
    };
    apply();
    void document.fonts?.ready.then(apply);
    return () => {
      alive = false;
    };
    // shape 가 이름과 줄 나눔을 모두 담는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, big, long, shape, stats]);

  const shown = Math.max(sel, 0);
  const u = stats.units[sel < 0 ? stats.busiest : sel];
  const lead = sel < 0 || sel === stats.busiest ? t(`retro.rc.busy.${kind}`) : t(kind === "weekly" ? "retro.rc.busy.onDay" : "retro.rc.busy.inPeriod", { name: labels[shown].long });
  const cut = u.tasks.length > MAX_LINES ? MAX_LINES - 1 : MAX_LINES;

  return (
    <div className="rcp-in">
      <h2 className="rcp-h rcp-lead rcp-up" key={lead}>
        {lead}
      </h2>
      <div className="rcp-ty" ref={box}>
        {rows.map((ids, r) => (
          <div key={r}>
            {ids.map((i) => (
              <button
                key={i}
                type="button"
                className={`rcp-up${i === sel ? " on" : ""}`}
                style={{ "--i": i * 0.6 } as React.CSSProperties}
                disabled={!stats.units[i].count}
                aria-pressed={i === sel}
                aria-label={t("retro.rc.unitCount", { name: labels[i].long, n: stats.units[i].count })}
                onClick={() => setSel(i)}
              >
                {labels[i].short}
                <span data-m aria-hidden="true">
                  {labels[i].short}
                </span>
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="rcp-tb" aria-live="polite">
        {sel >= 0 ? (
          <div key={sel}>
            <div className="hd rcp-up">
              <b>{t("retro.rc.count", { n: u.count })}</b>
              {u.entry ? (
                <button type="button" className="rcp-rd" onClick={() => u.entry && onOpen(u.entry, sel)}>
                  {t(`retro.rc.read.${kind}`)}
                </button>
              ) : null}
            </div>
            <ul>
              {u.tasks.slice(0, cut).map((x, i) => (
                <li key={i} className="rcp-up" style={{ "--i": i + 1 } as React.CSSProperties}>
                  {x}
                </li>
              ))}
              {u.tasks.length > cut ? (
                <li className="rcp-up mo" style={{ "--i": cut + 1 } as React.CSSProperties}>
                  {t("retro.rc.more", { n: u.tasks.length - cut })}
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
