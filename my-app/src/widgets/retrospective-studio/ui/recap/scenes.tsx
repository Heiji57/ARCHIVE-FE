import { useState, type CSSProperties, type ReactNode } from "react";
import type { RecapDoc, RecapSection } from "@/entities/entry/lib/recapMarkdown";
import type { JournalEntry } from "@/entities/entry/model/types";
import type { SummaryKind } from "@/entities/summary/model/types";
import { fromDateKey } from "@/shared/lib/date";
import { useTranslation } from "@/shared/lib/i18n";
import { sentenceWords } from "../../model/recap/glyphs";
import { refLabel, type UnitLabel } from "../../model/recap/labels";
import type { RecapStats } from "../../model/recap/recapStats";
import { MarkdownView } from "../MarkdownView";
import { useFit } from "./useFit";

const order = (i: number) => ({ "--i": i }) as CSSProperties;
/** 글이 길면 크기를 줄인다: [글자 수까지, 크기] 를 앞에서부터 본다. */
const sizeFor = (text: string, steps: Array<[number, number]>) => ({ "--fs": (steps.find(([n]) => text.length <= n) ?? steps[steps.length - 1])[1] }) as CSSProperties;

function Lines({ text }: { text: string }) {
  return text.split("\n").map((l, i) => (
    <span key={i} className="ln">
      {l}
    </span>
  ));
}

function BigLine({ text, cap, i }: { text: string; cap: number; i: number }) {
  const ref = useFit<HTMLDivElement>(text, 520, cap);
  return (
    <div className="rcp-fit rcp-rise" ref={ref} style={order(i)}>
      <span data-m>{text}</span>
    </div>
  );
}

export function TitleScene({ lines }: { lines: string[] }) {
  const { t } = useTranslation();
  return (
    <div className="rcp-in rcp-title">
      <h2 aria-label={lines.join(" ")}>
        {lines.map((x, i) => (
          <BigLine key={i} text={x} cap={lines.length === 1 ? 220 : 300} i={i} />
        ))}
      </h2>
      <p className="rcp-sub rcp-up" style={order(9)}>
        {t("retro.rc.ready")}
      </p>
    </div>
  );
}

export function DoneScene({ kind, total }: { kind: SummaryKind; total: number }) {
  const { t, locale } = useTranslation();
  const text = new Intl.NumberFormat(locale).format(total);
  const ref = useFit<HTMLDivElement>(text, 520, 380);
  return (
    <div className="rcp-in">
      <div className="rcp-echo rcp-fit" ref={ref} aria-hidden="true">
        {[2, 1, 0].map((i) => (
          <span key={i} style={order(i)}>
            {text}
          </span>
        ))}
        <span data-m>{text}</span>
      </div>
      <h2 className="rcp-h rcp-foot rcp-up" style={order(9)} aria-label={`${text} ${t(`retro.rc.done.${kind}`)}`}>
        <Lines text={t(`retro.rc.done.${kind}`)} />
      </h2>
    </div>
  );
}

export function WrittenScene({ kind, stats, labels }: { kind: SummaryKind; stats: RecapStats; labels: UnitLabel[] }) {
  const { t } = useTranslation();
  const monthLead = kind === "monthly" ? (fromDateKey(stats.days[0].key).getDay() + 6) % 7 : 0;
  let dots: ReactNode;
  if (kind === "yearly") {
    dots = (
      <div className="rcp-dots yr">
        {stats.units.map((u, m) => (
          <div key={u.key}>
            <b>{m + 1}</b>
            {stats.days
              .filter((d) => d.key.startsWith(u.key))
              .map((d, i) => (
                <i key={d.key} className={d.on ? "y" : undefined} style={order((m * 30 + i) * 0.03)} />
              ))}
          </div>
        ))}
      </div>
    );
  } else {
    dots = (
      <div className={`rcp-dots${kind === "monthly" || labels.some((l) => l.short.length > 2) ? " mo" : ""}`}>
        {Array.from({ length: monthLead }, (_, i) => (
          <u key={i} />
        ))}
        {stats.days.map((d, i) => (
          <i key={d.key} className={d.on ? "y" : undefined} style={order(i * (kind === "monthly" ? 0.28 : 1))}>
            <span>{kind === "monthly" ? +d.key.slice(8) : labels[i].short}</span>
          </i>
        ))}
      </div>
    );
  }
  return (
    <div className="rcp-in">
      <h2 className="rcp-h rcp-up">
        <Lines text={t("retro.rc.written", { days: stats.days.length, n: stats.written })} />
      </h2>
      <div className="rcp-foot" aria-hidden="true">
        {dots}
      </div>
    </div>
  );
}

export function SentenceScene({ kind, doc, stats, labels, onOpen }: { kind: SummaryKind; doc: RecapDoc; stats: RecapStats | null; labels: UnitLabel[]; onOpen: (e: JournalEntry, i: number) => void }) {
  const { t } = useTranslation();
  const did = (stats?.units ?? []).map((u, i) => ({ u, i })).filter(({ u }) => u.title);
  const words = doc.sentence ? sentenceWords(doc.sentence) : [];
  const body = doc.sentence?.replace(/\*\*/g, "") ?? "";
  return (
    <div className="rcp-in">
      {words.length ? (
        <>
          <h2 className="rcp-kick rcp-up">{t("retro.rc.oneLine")}</h2>
          <p className="rcp-sen" style={sizeFor(body, [[52, 54], [80, 46], [120, 39], [9999, 32]])}>
            {words.map((w, i) => (
              <span key={i} className="w" style={order(2 + i * 0.9)}>
                {w.map((x, k) => (x.em ? <em key={k}>{x.text}</em> : x.text))}
                {" "}
              </span>
            ))}
          </p>
        </>
      ) : (
        <h2 className="rcp-h rcp-up">{t("retro.rc.did")}</h2>
      )}
      {did.length ? (
        <ul className={`rcp-did rcp-foot ${kind}`}>
          {did.map(({ u, i }, j) => {
            const sub = kind === "weekly" ? u.tasks.filter((x) => x !== u.title).join(", ") : "";
            const inner = (
              <>
                <b>{labels[i].short}</b>
                <span>
                  {u.title}
                  {sub ? <small>{sub}</small> : null}
                </span>
              </>
            );
            return (
              <li key={u.key} className="rcp-up" style={order(8 + j)}>
                {u.entry ? (
                  <button type="button" onClick={() => u.entry && onOpen(u.entry, i)}>
                    {inner}
                  </button>
                ) : (
                  <div>{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

/** 섹션 본문: 단순한 목록이면 눌러 펼치는 줄, 아니면 마크다운 그대로. */
export function SectionBody({ section, find, onOpen, openFirst }: { section: RecapSection; find: (ref: string) => JournalEntry | null; onOpen: (e: JournalEntry) => void; openFirst: boolean }) {
  const { t, locale } = useTranslation();
  const items = section.items ?? [];
  const links = items.map((x) => x.refs.map((r) => ({ r, e: find(r) })).filter((x): x is { r: string; e: JournalEntry } => x.e !== null));
  const can = items.map((x, i) => !!x.note || links[i].length > 0);
  const [open, setOpen] = useState(() => (openFirst ? can.indexOf(true) : -1));
  if (!section.items) return <MarkdownView markdown={section.markdown} className="rcp-md" />;
  return (
    <div className="rcp-rows">
      {items.map((x, i) => (
        <div key={i} className={`row rcp-up${open === i ? " op" : ""}`} style={order(3 + i * 2)}>
          {can[i] ? (
            <button type="button" aria-expanded={open === i} onClick={() => setOpen((v) => (v === i ? -1 : i))}>
              {x.text}
            </button>
          ) : (
            <p className="tx">{x.text}</p>
          )}
          {can[i] ? (
            <div className="m" inert={open !== i}>
              <div>
                {x.note ? <p>{x.note}</p> : null}
                {links[i].map(({ r, e }) => (
                  <button key={r} type="button" className="lk" onClick={() => onOpen(e)}>
                    {t("retro.rc.readRef", { date: refLabel(locale, r) })}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function SectionScene({ section, find, onOpen }: { section: RecapSection; find: (ref: string) => JournalEntry | null; onOpen: (e: JournalEntry) => void }) {
  const { t } = useTranslation();
  const title = section.title || t("retro.rc.body");
  return (
    <div className="rcp-in">
      <h2 className="rcp-h rcp-sec rcp-up" style={sizeFor(title, [[6, 104], [10, 80], [18, 60], [9999, 44]])}>
        {title}
      </h2>
      <div className="rcp-foot">
        <SectionBody section={section} find={find} onOpen={onOpen} openFirst />
      </div>
    </div>
  );
}

export function FinalScene({ name, title, stats, onAll, onClose }: { name: string; title: string; stats: RecapStats | null; onAll: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const graph = stats !== null && stats.max > 0;
  return (
    <div className="rcp-in">
      <div className={`rcp-card rcp-pop${graph ? "" : " bare"}`}>
        <p className="t">
          <span>{name}</span>
          <span>A.R.C.H.I.V.E</span>
        </p>
        <h2 style={sizeFor(title, [[16, 58], [26, 50], [42, 42], [9999, 34]])}>{title}</h2>
        {graph ? (
          <div className="mb" aria-hidden="true">
            {stats.units.map((u, i) => (
              <i key={u.key} style={{ height: `${(u.count / stats.max) * 100}%`, ...order(6 + i * 0.5) }} />
            ))}
          </div>
        ) : null}
        {stats && (stats.total || stats.written) ? (
          <dl>
            {stats.total ? (
              <div>
                <dt>{t("retro.rc.statDone")}</dt>
                <dd>{t("retro.rc.count", { n: stats.total })}</dd>
              </div>
            ) : null}
            {stats.written ? (
              <div>
                <dt>{t("retro.rc.statWritten")}</dt>
                <dd>{t("retro.rc.statWrittenN", { n: stats.written })}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </div>
      <div className="rcp-btns rcp-up" style={order(10)}>
        <button type="button" onClick={onAll}>
          {t("retro.rc.readAll")}
        </button>
        <button type="button" className="ok" onClick={onClose}>
          {t("retro.rc.ok")}
        </button>
      </div>
    </div>
  );
}
