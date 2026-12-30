import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { isEmptySummary, parseRecap } from "@/entities/entry/lib/recapMarkdown";
import type { JournalEntry } from "@/entities/entry/model/types";
import type { SummaryKind } from "@/entities/summary/model/types";
import { useTranslation } from "@/shared/lib/i18n";
import { useLatestRef } from "@/shared/lib/useLatestRef";
import { ICON_STROKE } from "@/shared/ui/icons";
import { useEntryState } from "../../model/entryState";
import { defaultTitle } from "../../model/format";
import { addSeen, isSeen, latestSeen, readSeen, recapKey } from "../../model/recap/seenRecaps";
import { useRecapStats } from "../../model/recap/useRecapStats";
import { retroPeriod } from "../../model/retroList";
import { useRetroStudio } from "../../model/retroStudio";
import { usePushRetro } from "../../model/usePushRetro";
import { EntryMenu } from "../EntryMenu";
import { PopMenu } from "../PopMenu";
import { RecapPlayer, type RecapControls } from "./RecapPlayer";

/** 숫자와 확인 기록을 이만큼까지만 기다린다. */
const WAIT_MS = 1000;
/** 위에 뜬 다른 창(요약 만들기, 만드는 중)이 키를 받아야 할 때. */
const OTHER_DIALOG = "dialog[open], .summary-overlay";
const FOCUSABLE = "button:not(:disabled), a[href], input, [tabindex='-1'].rcp-sheet";

/**
 * 주간·월간·연간 회고. 앱 전체를 덮고, 읽기만 한다.
 * 처음 보는 회고면 첫 애니메이션부터, 본 회고면 제목 장면부터 시작한다.
 */
export function RecapScreen({ entry, onClose }: { entry: JournalEntry; onClose: () => void }) {
  const { t, locale } = useTranslation();
  const s = useRetroStudio();
  const { state, settingsReady, patchSettings, reloadEntry, startSummary } = useArchiveApp();
  const { pending, failed } = useEntryState(entry);
  const empty = !pending && !failed && isEmptySummary(entry.content);
  const plays = !pending && !failed && !empty;
  const { canPush, pushing, push } = usePushRetro(entry);
  const data = useRecapStats(entry);
  const doc = useMemo(() => parseRecap(entry.content), [entry.content]);
  const [menuOpen, setMenuOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const controls = useRef<RecapControls | null>(null);

  // 목록이 준 요약에는 끝 날짜가 없고 옛 글일 수 있어 한 번 다시 읽는다.
  const [fresh, setFresh] = useState(false);
  const reload = useLatestRef(reloadEntry);
  useEffect(() => {
    let alive = true;
    void reload.current(entry.id, { summary: true }).finally(() => alive && setFresh(true));
    return () => {
      alive = false;
    };
  }, [entry.id, reload]);
  const [late, setLate] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setLate(true), WAIT_MS);
    return () => window.clearTimeout(id);
  }, []);
  const go = late || (fresh && settingsReady && data.state !== "loading");

  /** 시작할 때 정한다: 처음 보는 회고인지, 몇 번째 재생인지. 다시 정리해 글이 바뀌면 제목 장면부터. */
  const ui = state.settings.uiPreferences;
  const key = recapKey(entry);
  const [play, setPlay] = useState<{ n: number; opening: boolean; content: string } | null>(null);
  if (plays && go && play?.content !== entry.content) {
    setPlay({ n: (play?.n ?? 0) + 1, opening: play === null && !(settingsReady && isSeen(readSeen(ui), key)), content: entry.content });
  }

  // 화면이 뜬 순간 확인한 것으로 친다. 서버 설정을 읽기 전에는 적지 않는다(다른 기기의 기록을 덮지 않게).
  // 회고 하나에 한 번만 적는다: 저장에 실패해 되돌아와도 다시 적기를 되풀이하지 않는다.
  const shown = play !== null;
  const marked = useRef("");
  const save = useLatestRef({ ui, patchSettings });
  useEffect(() => {
    if (!shown || !settingsReady || marked.current === key) return;
    marked.current = key;
    if (isSeen(readSeen(save.current.ui), key)) return;
    void latestSeen(save.current.ui).then((seen) => save.current.patchSettings({ uiPreferences: { ...save.current.ui, seenRecaps: addSeen(seen, key) } }));
  }, [shown, settingsReady, key, save]);

  // 초점: 열리면 이 층으로, 닫으면 원래 자리로.
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    root.current?.focus();
    return () => from?.focus?.();
  }, []);

  const onKey = (e: KeyboardEvent) => {
    if (document.querySelector(OTHER_DIALOG) || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target as HTMLElement;
    if (e.key === "Tab") {
      const scope = root.current?.querySelector<HTMLElement>(".rcp-shw") ?? root.current;
      const items = [...(scope?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((x) => !x.closest("[inert]") && x.offsetParent !== null);
      if (!items.length) return;
      const i = items.indexOf(document.activeElement as HTMLElement);
      const edge = e.shiftKey ? i <= 0 : i === items.length - 1 || i < 0;
      if (!edge) return;
      e.preventDefault();
      items[e.shiftKey ? items.length - 1 : 0].focus();
      return;
    }
    if (menuOpen) return; // 메뉴가 제 키를 처리한다
    // 뒤에 깔린 화면의 단축키(N, 넘기기 화살표)가 움직이지 않게 여기서 멈춘다.
    e.stopPropagation();
    const onButton = !!el.closest("button, a");
    if (e.key === "Escape") {
      e.preventDefault();
      if (!controls.current?.back()) onClose();
    } else if (e.key === "ArrowRight" || (!onButton && (e.key === " " || e.key === "Enter"))) {
      if (el.closest(".rcp-sheet")) return;
      e.preventDefault();
      controls.current?.next();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      controls.current?.prev();
    }
  };
  const keyRef = useLatestRef(onKey);
  useEffect(() => {
    const f = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", f, true);
    return () => window.removeEventListener("keydown", f, true);
  }, [keyRef]);

  const kind = entry.retroType as SummaryKind;
  const name = defaultTitle(t, locale, entry.retroType, entry.dateKey);
  const period = retroPeriod(entry.retroType, entry.dateKey, entry.periodEnd);
  const again = () => s.setSummaryKind(kind, period);

  const menu = (
    <PopMenu trigger={<MoreHorizontal size={18} strokeWidth={ICON_STROKE} aria-hidden="true" />} triggerClass="m" triggerLabel={t("retro.rc.more.label")} side="r" onOpenChange={setMenuOpen}>
      {(close) => (
        <EntryMenu
          entry={entry}
          close={close}
          canPush={canPush && plays}
          pushing={pushing}
          onPush={() => {
            close();
            void push();
          }}
          before={
            <>
              {play ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    setPlay({ ...play, n: play.n + 1, opening: true });
                  }}
                >
                  {t("retro.rc.replay")}
                </button>
              ) : null}
              {pending ? null : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    again();
                  }}
                >
                  {t("retro.rc.again")}
                </button>
              )}
            </>
          }
        />
      )}
    </PopMenu>
  );

  const message = pending
    ? { title: t("retro.rc.waitTitle"), desc: t("retro.rc.waitDesc") }
    : failed
      ? { title: t("retro.rc.failTitle"), desc: t("retro.rc.failDesc") }
      : empty
        ? { title: t("retro.rc.emptyTitle"), desc: t("retro.rc.emptyDesc") }
        : null;

  return createPortal(
    <div className={`rcp rcp-${kind}`} ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t("retro.rc.label", { title: name })}>
      {message ? (
        <div className="rcp-stage">
          <div className="rcp-msg" role="status">
            <p className="kk">{name}</p>
            <h2>{message.title}</h2>
            <p>{message.desc}</p>
            {failed ? (
              <button type="button" className="rcp-rd" onClick={() => startSummary(kind, period.end, period.start, false)}>
                {t("retro.rc.again")}
              </button>
            ) : null}
          </div>
          <div className="rcp-top t-d">
            <div className="rcp-acts">
              {menu}
              <button type="button" className="x" onClick={onClose}>
                {t("retro.rc.close")}
              </button>
            </div>
          </div>
        </div>
      ) : play ? (
        <RecapPlayer
          key={play.n}
          entry={entry}
          doc={doc}
          data={data}
          weekStart={state.settings.weekStart}
          opening={play.opening}
          held={menuOpen || s.summaryKind !== null || state.pendingSummary !== null}
          menu={menu}
          controlsRef={controls}
          onClose={onClose}
        />
      ) : null}
    </div>,
    document.body,
  );
}
