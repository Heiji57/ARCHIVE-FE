import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { recapCardText, type RecapDoc } from "@/entities/entry/lib/recapMarkdown";
import type { JournalEntry } from "@/entities/entry/model/types";
import type { SummaryKind } from "@/entities/summary/model/types";
import { useTranslation } from "@/shared/lib/i18n";
import { defaultTitle, longDate, periodText, retroTitle } from "../../model/format";
import { bigTitle, unitLabel } from "../../model/recap/labels";
import { recapUnits, sceneIds, type SceneId } from "../../model/recap/recapStats";
import type { RecapData } from "../../model/recap/useRecapStats";
import { retroPeriod } from "../../model/retroList";
import { BusyScene } from "./BusyScene";
import { RecapOpening } from "./RecapOpening";
import { RecapSheet, type SheetContent } from "./RecapSheet";
import { DoneScene, FinalScene, SectionScene, SentenceScene, TitleScene, WrittenScene } from "./scenes";

/** RecapScreen 의 키보드 처리가 부르는 동작. back 은 닫은 것이 있으면 true. */
export interface RecapControls {
  next: () => void;
  prev: () => void;
  back: () => boolean;
}

type Tone = "k" | "d" | "w" | "l";
const TONE: Partial<Record<SceneId, Tone>> = { title: "k", done: "d", busy: "d", written: "k", sentence: "d", final: "d" };
const toneOf = (id: SceneId): Tone => TONE[id] ?? (["w", "l", "k"] as const)[+id.slice(4) % 3];

/** 넘기는 선이 화면을 칠하는 시간. CSS rcp-ink 와 같다. */
const TURN_MS = 600;
const BASE_MS: Partial<Record<SceneId, number>> = { title: 4200, done: 5500, busy: 12000, written: 6000, sentence: 9000 };
/** 글이 많은 장면은 읽을 시간을 더 준다. */
const readMs = (chars: number) => Math.min(30000, 5000 + chars * 45);

interface Visit {
  key: number;
  scene: SceneId;
  dir: 1 | -1;
}

const prefersStill = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function useTabHidden() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const f = () => setHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);
  return hidden;
}

export function RecapPlayer({
  entry,
  doc,
  data,
  weekStart,
  opening,
  held,
  menu,
  controlsRef,
  onClose,
}: {
  entry: JournalEntry;
  doc: RecapDoc;
  data: RecapData;
  weekStart: "mon" | "sun";
  opening: boolean;
  /** 메뉴나 다른 창이 열려 있어 멈춰 있어야 하는지. */
  held: boolean;
  menu: ReactNode;
  controlsRef: RefObject<RecapControls | null>;
  onClose: () => void;
}) {
  const { t, locale } = useTranslation();
  const [still] = useState(prefersStill);
  const [playing, setPlaying] = useState(!opening || still);
  const [visits, setVisits] = useState<Visit[]>([{ key: 0, scene: "title", dir: 1 }]);
  /** 장면 안을 만진 방문. 그 장면은 직접 넘길 때까지 멈춘다. */
  const [touched, setTouched] = useState(-1);
  const [sheet, setSheet] = useState<SheetContent | null>(null);
  const hidden = useTabHidden();

  const kind = entry.retroType as SummaryKind;
  const { stats, find } = data;
  const units = useMemo(() => {
    if (stats) return stats.units;
    const p = retroPeriod(entry.retroType, entry.dateKey, entry.periodEnd);
    return recapUnits(kind, p.start, p.end, weekStart);
  }, [stats, kind, entry.retroType, entry.dateKey, entry.periodEnd, weekStart]);
  const labels = useMemo(() => units.map((_, i) => unitLabel(t, locale, kind, units, i)), [units, t, locale, kind]);
  const ids = useMemo(() => sceneIds(doc, stats), [doc, stats]);

  const cur = visits[visits.length - 1];
  // 위치는 번호가 아니라 장면 이름이다. 숫자가 늦게 와 장면이 끼어들어도 지금 장면은 그대로다.
  const index = Math.max(0, ids.indexOf(cur.scene));

  const go = (dir: 1 | -1) => {
    if (!playing) {
      setPlaying(true);
      return;
    }
    const scene = ids[index + dir];
    if (!scene) return;
    const next: Visit = { key: cur.key + 1, scene, dir };
    setVisits(still ? [next] : [cur, next]);
  };
  // 선이 다 칠하면 앞 장면을 뗀다. 그 전에 또 넘기면 go 가 앞 장면을 버린다.
  useEffect(() => {
    if (visits.length < 2) return;
    const id = window.setTimeout(() => setVisits((v) => v.slice(-1)), TURN_MS + 20);
    return () => window.clearTimeout(id);
  }, [visits]);

  // 장면이 바뀌면 제목만 화면 낭독기에 알린다(장면 전체를 읽으면 너무 길다).
  const stage = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!playing || !live.current) return;
    const h = stage.current?.querySelector(".rcp-sc:not(.old) h2");
    live.current.textContent = h?.getAttribute("aria-label") ?? h?.textContent ?? "";
  }, [playing, cur.key]);

  useEffect(() => {
    controlsRef.current = {
      next: () => !sheet && go(1),
      prev: () => !sheet && go(-1),
      back: () => {
        if (!sheet) return false;
        setSheet(null);
        return true;
      },
    };
    return () => {
      controlsRef.current = null;
    };
  });

  const name = defaultTitle(t, locale, entry.retroType, entry.dateKey);
  const openEntry = (e: JournalEntry, i?: number) =>
    setSheet({
      kicker: e.retroType === "daily" ? longDate(locale, e.dateKey) : i !== undefined ? labels[i].full : periodText(locale, e),
      title: retroTitle(t, locale, e),
      markdown: e.isSummary ? recapCardText(e.content) : e.content,
      tasks: e.retroType === "daily" ? (stats?.units.find((u) => u.entry?.id === e.id && u.from === u.to)?.tasks ?? []) : [],
    });
  const openAll = () =>
    setSheet({ kicker: doc.title ? name : periodText(locale, entry), title: doc.title ?? name, markdown: recapCardText(entry.content), tasks: [] });

  const paused = held || hidden || sheet !== null || touched === cur.key;
  const chars =
    cur.scene === "sentence" ? (doc.sentence?.length ?? 0) + units.length * 25 : cur.scene.startsWith("sec-") ? (doc.sections[+cur.scene.slice(4)]?.markdown.length ?? 0) : 0;
  const ms = Math.max(BASE_MS[cur.scene] ?? 8000, chars ? readMs(chars) : 0) + (cur.key ? TURN_MS : 0);

  const render = (v: Visit): ReactNode => {
    switch (v.scene) {
      case "title":
        return <TitleScene lines={bigTitle(t, locale, kind, entry.dateKey)} />;
      case "done":
        return stats ? <DoneScene kind={kind} total={stats.total} /> : null;
      case "busy":
        return stats ? <BusyScene kind={kind} stats={stats} labels={labels} delay={v.key ? TURN_MS : 0} still={still} onOpen={openEntry} /> : null;
      case "written":
        return stats ? <WrittenScene kind={kind} stats={stats} labels={labels} /> : null;
      case "sentence":
        return <SentenceScene kind={kind} doc={doc} stats={stats} labels={labels} onOpen={openEntry} />;
      case "final":
        return <FinalScene name={name} title={doc.title ?? name} stats={stats} onAll={openAll} onClose={onClose} />;
      default: {
        const s = doc.sections[+v.scene.slice(4)];
        return s ? <SectionScene section={s} find={find} onOpen={openEntry} /> : null;
      }
    }
  };

  const tone = playing ? toneOf(cur.scene) : "d";
  return (
    <div
      className="rcp-stage"
      ref={stage}
      onClick={(e) => {
        if ((e.target as Element).closest("button, a, .rcp-top, .rcp-shw") || window.getSelection()?.toString()) return;
        const r = e.currentTarget.getBoundingClientRect();
        go(playing && e.clientX - r.left < r.width / 3 ? -1 : 1);
      }}
    >
      {playing ? (
        visits.map((v) => {
          const old = v !== cur;
          return (
            <section
              key={v.key}
              className={`rcp-sc t-${toneOf(v.scene)}${old ? " old" : ""}`}
              style={{ "--d": v.key ? `${TURN_MS - 40}ms` : "100ms" } as React.CSSProperties}
              inert={old}
              onClickCapture={(e) => {
                if ((e.target as Element).closest("button, a")) setTouched(v.key);
              }}
              onWheel={() => setTouched(v.key)}
              onTouchMove={() => setTouched(v.key)}
            >
              {render(v)}
            </section>
          );
        })
      ) : (
        <RecapOpening
          kind={kind}
          known={stats !== null}
          stops={units.map((_, i) => ({ label: labels[i].short, title: stats?.units[i].title ?? "", count: stats?.units[i].count ?? 0 }))}
          onDone={() => setPlaying(true)}
        />
      )}
      {visits.length > 1 ? (
        <svg key={`ink${cur.key}`} className={`rcp-ink t-${toneOf(cur.scene)}${cur.dir < 0 ? " back" : ""}`} viewBox="0 0 100 90" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength={1} d="M-45 15H100C145 15 145 45 100 45H0C-45 45 -45 75 0 75H145" />
        </svg>
      ) : null}

      <div className={`rcp-top t-${tone}`}>
        {playing ? (
          <div className="rcp-bars" aria-hidden="true">
            {ids.map((id, i) => {
              const last = index === ids.length - 1;
              if (i !== index || last || still) return <i key={id} className={i <= index ? "f" : undefined} />;
              return (
                <i key={id}>
                  <u key={cur.key} style={{ animationDuration: `${ms}ms`, animationPlayState: paused ? "paused" : "running" }} onAnimationEnd={() => go(1)} />
                </i>
              );
            })}
          </div>
        ) : null}
        <div className="rcp-acts">
          {menu}
          <button type="button" className="x" onClick={onClose}>
            {t("retro.rc.close")}
          </button>
        </div>
      </div>
      <p className="rcp-live" aria-live="polite" ref={live} />
      {sheet ? <RecapSheet content={sheet} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}
