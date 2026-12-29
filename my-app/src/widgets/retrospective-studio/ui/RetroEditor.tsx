import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronLeft, Maximize, Minimize, MoreHorizontal, RefreshCw } from "lucide-react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import type { JournalEntry } from "@/entities/entry/model/types";
import type { GitHubCommit } from "@/entities/github/model/types";
import { doneOn } from "@/entities/todo/lib/doneOn";
import type { Todo } from "@/entities/todo/model/types";
import { useTranslation, type TranslationKey } from "@/shared/lib/i18n";
import { canUseGithub } from "@/shared/lib/permissions";
import { ICON_STROKE } from "@/shared/ui/icons";
import { EditorErrorBoundary } from "@/shared/ui/rich-editor";
import { defaultTitle, KIND_RETRO_KEY, periodText } from "../model/format";
import { nextDayKey, prevActions } from "../model/retroList";
import { useRetroStudio } from "../model/retroStudio";
import { usePushRetro } from "../model/usePushRetro";
import { EntryMenu } from "./EntryMenu";
import { PopMenu } from "./PopMenu";

// TipTap 편집기는 번들이 커서 회고 편집기를 열 때만 불러온다.
const RichEditor = lazy(() => import("@/shared/ui/rich-editor/ui/RichEditor"));

const QS: TranslationKey[] = ["retro.ed.q1", "retro.ed.q2", "retro.ed.q3", "retro.ed.q4"];
const i15 = { size: 15, strokeWidth: ICON_STROKE, "aria-hidden": true } as const;

/** 회고 쓰기 화면(시안 d-retro2 editor()): 위 막대, 머리, AI 요약 띠, 지난번 약속, 본문, 그날 한 일, 커밋. */
export function RetroEditor({ entry }: { entry: JournalEntry }) {
  const { t, locale } = useTranslation();
  const s = useRetroStudio();
  const app = useArchiveApp();
  const { state, updateEntry, loadCommits, moveTodo, addTodo } = app;
  const [focus, setFocus] = useState(false);
  const [saving, setSaving] = useState(false);
  const saveTimer = useRef(0);
  const [prevOpen, setPrevOpen] = useState(false);
  const [prevDone, setPrevDone] = useState<Set<string>>(() => new Set());
  const [qi, setQi] = useState(0);
  const [moved, setMoved] = useState<Todo[]>([]);
  const isDaily = entry.retroType === "daily";

  const dirty = () => {
    setSaving(true);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => setSaving(false), 600);
  };
  useEffect(() => () => window.clearTimeout(saveTimer.current), []);

  // Ctrl+Shift+F 집중 쓰기, Esc 로 끝내기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setFocus((v) => !v);
      } else if (focus && e.key === "Escape" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        setFocus(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus]);

  const prev = useMemo(() => prevActions(state.entries, entry), [state.entries, entry]);
  const dayTodos = useMemo(() => {
    if (!isDaily) return { done: [], open: [] };
    const done = state.todos.filter((x) => !x.isVirtual && doneOn(x, entry.dateKey));
    const open = state.todos.filter((x) => !x.isVirtual && x.dateKey === entry.dateKey && x.status !== "done");
    return { done, open: [...open, ...moved.filter((m) => !open.some((o) => o.id === m.id))] };
  }, [isDaily, state.todos, entry.dateKey, moved]);

  // ─── GitHub(기존 동작 유지: 그날 커밋, 저장소에 push) ───────────────────
  const githubOn = canUseGithub(state.github);
  const connected = state.github.status === "connected";
  const [commits, setCommits] = useState<GitHubCommit[] | null>(null);
  const [loadingCommits, setLoadingCommits] = useState(false);
  const loadDayCommits = () => {
    setLoadingCommits(true);
    void loadCommits(entry.dateKey)
      .then(setCommits)
      .finally(() => setLoadingCommits(false));
  };
  const commitsLoaded = useRef(false);
  useEffect(() => {
    if (!isDaily || !connected || commitsLoaded.current) return;
    commitsLoaded.current = true;
    // 커밋 받기 시작 표시(표준 패턴)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadingCommits(true);
    void loadCommits(entry.dateKey)
      .then(setCommits)
      .finally(() => setLoadingCommits(false));
  }, [isDaily, connected, entry.dateKey, loadCommits]);

  const { canPush, pushing, push } = usePushRetro(entry);

  // ─── 본문 목록 줄 옆 "→ 할 일로" (시안 F1) ─────────────────────────────
  const edRef = useRef<HTMLDivElement>(null);
  const [f1, setF1] = useState<{ text: string; left: number; top: number } | null>(null);
  const onMove = (e: React.MouseEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest(".rv-f1")) return;
    const li = el.closest<HTMLElement>(".rv-body li");
    const box = edRef.current;
    if (!li || !box || !li.textContent?.trim()) {
      if (f1) setF1(null);
      return;
    }
    const br = box.getBoundingClientRect();
    const r = li.getBoundingClientRect();
    const text = li.textContent.trim();
    if (f1?.text === text) return;
    setF1({ text, left: Math.min(r.right - br.left + 8, br.width - 96), top: r.top - br.top + 2 });
  };
  const sendToTodo = () => {
    if (!f1) return;
    const title = f1.text.slice(0, 200);
    addTodo(title, nextDayKey(s.today));
    s.toast(t("retro.ed.toTodoToast", { t: title.slice(0, 20) }));
    setF1(null);
  };

  const kindLabel = t(KIND_RETRO_KEY[entry.retroType]);
  const dflt = defaultTitle(t, locale, entry.retroType, entry.dateKey);
  const titleValue = /^\d{4}-\d{2}-\d{2}\s/.test(entry.title) ? "" : entry.title;

  return (
    <div className={`rv-ed${focus ? " zen" : ""}`} ref={edRef} onMouseMove={onMove} onMouseLeave={() => setF1(null)}>
      <div className="rv-eb">
        {!focus ? (
          <button type="button" className="rv-bt g" onClick={s.closeEntry}>
            <ChevronLeft size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
            {t("retro.ed.back")}
          </button>
        ) : null}
        <span className="sp" />
        {githubOn && connected ? (
          <span className={`rv-sync${entry.synced ? " on" : ""}`}>{t(entry.synced ? "retro.ed.synced" : "retro.ed.unsynced")}</span>
        ) : null}
        <span className="sv" aria-live="polite">
          {t(saving ? "retro.ed.saving" : "retro.ed.saved")}
        </span>
        <button
          type="button"
          className="rv-ib"
          aria-pressed={focus}
          aria-label={t("retro.ed.focus")}
          title={t(focus ? "retro.ed.focusEnd" : "retro.ed.focusTitle")}
          onClick={() => setFocus((v) => !v)}
        >
          {focus ? <Minimize {...i15} /> : <Maximize {...i15} />}
        </button>
        <PopMenu trigger={<MoreHorizontal {...i15} />} triggerClass="rv-ib" triggerLabel={t("retro.ed.more")} side="r">
          {(close) => (
            <EntryMenu
              entry={entry}
              close={close}
              canPush={canPush}
              pushing={pushing}
              onPush={() => {
                close();
                void push();
              }}
            />
          )}
        </PopMenu>
      </div>
      <div className="rv-es">
        <article className="rv-doc">
          <div className="rv-meta">
            <span className="q-ty">{kindLabel}</span>
            <span>{periodText(locale, entry)}</span>
          </div>
          <input
            className="rv-ttl"
            aria-label={t("retro.ed.titleLabel")}
            value={titleValue}
            placeholder={dflt}
            onChange={(e) => {
              updateEntry(entry.id, { title: e.target.value });
              dirty();
            }}
          />
          <p className="rv-hint">{t("retro.ed.hintDefault", { title: dflt })}</p>

          {prev.length ? (
            <div className="rv-prev" data-open={prevOpen ? "true" : undefined}>
              <button type="button" aria-expanded={prevOpen} onClick={() => setPrevOpen((v) => !v)}>
                {t("retro.ed.prev")}
                <b>
                  {prev.filter((x) => prevDone.has(x.key)).length} / {prev.length}
                </b>
                <ChevronDown size={14} strokeWidth={ICON_STROKE} aria-hidden="true" className="cv" />
              </button>
              {prevOpen ? (
                <ul>
                  {prev.map((x) => {
                    const on = prevDone.has(x.key);
                    return (
                      <li key={x.key} className={on ? "on" : undefined}>
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            setPrevDone((p) => {
                              const n = new Set(p);
                              if (on) n.delete(x.key);
                              else n.add(x.key);
                              return n;
                            })
                          }
                        >
                          <Ck st={on ? "done" : "todo"} />
                          <span>{x.text}</span>
                        </button>
                        <small>{`${+x.fromDateKey.slice(5, 7)}/${+x.fromDateKey.slice(8, 10)}`}</small>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}

          {isDaily && !entry.content.trim() ? (
            <div className="rv-ask">
              <b>{t(QS[qi])}</b>
              <button type="button" onClick={() => setQi((i) => (i + 1) % QS.length)}>
                {t("retro.ed.otherQ")}
              </button>
            </div>
          ) : null}

          <div className="rv-body">
            <EditorErrorBoundary fallback={(error) => <div className="rv-ban fail">{error.message}</div>}>
              <Suspense fallback={<p className="rv-load">{t("retro.editor.loadingEditor")}</p>}>
                <RichEditor
                  key={entry.id}
                  value={entry.content}
                  placeholder={t("retro.ed.placeholder")}
                  onChange={(md) => {
                    // 처음 불러올 때 편집기가 같은 글을 다시 내보내는 것은 고친 것이 아니다
                    if (md === entry.content) return;
                    updateEntry(entry.id, { content: md });
                    dirty();
                  }}
                  spellCheck={state.settings.spellCheck}
                />
              </Suspense>
            </EditorErrorBoundary>
          </div>

          {isDaily ? (
            <section className="rv-done" aria-label={t("retro.ed.done")}>
              <h3>
                {t("retro.ed.done")} <em>{dayTodos.done.length}</em>
                {dayTodos.open.length ? <em>{t("retro.ed.openN", { n: dayTodos.open.length })}</em> : null}
              </h3>
              {dayTodos.done.length === 0 ? <p className="rv-none-l">{t("retro.ed.noneDone")}</p> : null}
              {dayTodos.done.map((x) => (
                <div key={x.id} className="rv-mr">
                  <Ck st="done" />
                  <span>{x.title}</span>
                  <em>{fmtTime(locale, x.startTime)}</em>
                </div>
              ))}
              {dayTodos.open.map((x) => {
                const mv = moved.some((m) => m.id === x.id);
                return (
                  <div key={x.id} className={`rv-mr${mv ? " moved" : ""}`}>
                    <Ck st={x.status === "in-progress" ? "doing" : "todo"} />
                    <span>{x.title}</span>
                    {mv ? (
                      <em>{t("retro.ed.carried")}</em>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="f3"
                          onClick={() => {
                            setMoved((m) => [...m, x]);
                            moveTodo(x.id, nextDayKey(s.today));
                            s.toast(t("retro.ed.carriedToast"));
                          }}
                        >
                          {t("retro.ed.carry")}
                        </button>
                        <em>{fmtTime(locale, x.startTime)}</em>
                      </>
                    )}
                  </div>
                );
              })}
            </section>
          ) : null}

          {isDaily && githubOn && connected ? (
            <section className="rv-done" aria-label={t("retro.ed.commits")}>
              <h3>
                {t("retro.ed.commits")} <em>{commits?.length ?? 0}</em>
                <button type="button" className="rv-ib xs" aria-label={t("retro.ed.commitsRefresh")} onClick={loadDayCommits} disabled={loadingCommits}>
                  <RefreshCw size={12} strokeWidth={ICON_STROKE} aria-hidden="true" />
                </button>
              </h3>
              {loadingCommits && !commits ? <p className="rv-none-l">{t("retro.load.loading")}</p> : null}
              {commits && commits.length === 0 ? <p className="rv-none-l">{t("retro.ed.commitsNone")}</p> : null}
              {commits?.map((c) => (
                <a key={c.sha} className="rv-mr" href={c.htmlUrl} target="_blank" rel="noopener noreferrer">
                  <code>{c.sha.slice(0, 7)}</code>
                  <span>{c.message.split("\n")[0]}</span>
                  <em>{c.fullName}</em>
                </a>
              ))}
            </section>
          ) : null}
        </article>
      </div>
      {f1 ? (
        <button type="button" className="rv-f1" style={{ left: f1.left, top: f1.top }} onClick={sendToTodo}>
          {t("retro.ed.toTodo")}
        </button>
      ) : null}
    </div>
  );
}

function fmtTime(locale: string, hhmm?: string | null): string {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(new Date(2000, 0, 1, h, m));
}

function Ck({ st }: { st: "done" | "doing" | "todo" }) {
  if (st === "done")
    return (
      <span className="rv-ck">
        <Check size={9} strokeWidth={3} aria-hidden="true" />
      </span>
    );
  return <span className={`rv-ck ${st === "doing" ? "d" : "o"}`} />;
}
