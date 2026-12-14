import { useMemo, useState } from "react";
import type { Todo } from "@/entities/todo/model/types";
import { apiBatchUpdateTodos, apiErrorMessageKey, batchFailures, isApiError, revertPatchFrom } from "@/shared/api";
import { useFeatureSource } from "@/shared/lib/serverFeatures";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useTodayKey } from "@/app/providers/useToday";
import { useTranslation } from "@/shared/lib/i18n";
import { fromDateKey } from "@/shared/lib/date";
import { fmtMonthDayShort, formatKey, useTodoDrag } from "@/widgets/calendar-dashboard";
import { useTodoEditor } from "@/widgets/todo-editor";
import { dueBand, dueTag, nextDay } from "../model/dueBand";
import { useDueTodos } from "../model/useDueTodos";
import { PanelRow } from "./PanelRow";

/** 마감 탭 숫자(지난 마감 + 7일 안)와 지난 마감이 있는지. */
// eslint-disable-next-line react-refresh/only-export-components
export function useDueSummary(): { n: number; late: boolean } {
  const todos = useDueTodos();
  const today = useTodayKey();
  return useMemo(() => {
    const b = dueBand(todos, today);
    return { n: b.reduce((a, d) => a + d.todos.length, 0), late: b[0]?.overdue ?? false };
  }, [todos, today]);
}

/**
 * 마감 탭(시안 rpanel.js 마감 2번 일주일 띠): 지남 칸과 오늘부터 7일, 날을 누르면 그날 마감만.
 * 실제 모드는 서버의 지난 마감·마감 조회(`overdueQuery`)로 불러온 범위 밖의 마감도 채운다(useDueTodos).
 */
export function DueTab() {
  const { t, locale } = useTranslation();
  const { updateTodo, applyServerTodos, pushNotification } = useArchiveApp();
  const batch = useFeatureSource("todoBatch") === "live";
  const [undo, setUndo] = useState<Todo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const todos = useDueTodos();
  const today = useTodayKey();
  const editor = useTodoEditor();
  const drag = useTodoDrag();
  const [sel, setSel] = useState<string | null>(null);
  const band = useMemo(() => dueBand(todos, today), [todos, today]);
  const late = band[0]?.overdue ? band[0] : null;
  const all = band.flatMap((d) => d.todos);

  const fail = (e: unknown) => {
    const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
    const first = isApiError(e) ? batchFailures(e)[0] : undefined;
    const firstKey = first ? apiErrorMessageKey(first.code) : null;
    pushNotification("warning", [key ? t(key) : t("auth.error.network"), firstKey ? t(firstKey) : ""].filter(Boolean).join(" "), "", {
      category: "system",
      transient: true,
    });
  };
  /** 지난 마감을 한꺼번에 오늘로(마감일이 있으면 마감도 오늘로). 실제 모드는 POST /todos/batch(전부 성공하거나 전부 롤백)와 되돌리기. */
  const moveLateToToday = async () => {
    const targets = late?.todos ?? [];
    if (!targets.length || busy) return;
    if (!batch) {
      for (const x of targets) updateTodo(x.id, { dateKey: today, ...(x.dueDate ? { dueDate: today } : {}) });
      return;
    }
    setBusy(true);
    try {
      const res = await apiBatchUpdateTodos(
        targets.map((x) => ({
          id: x.id,
          patch: { recurrence_scope: "this", date_key: today, ...(x.dueDate ? { due_date_key: today } : {}) },
        })),
      );
      applyServerTodos(res.todos);
      setUndo(res.previous);
      pushNotification("success", t("attention.moved", { n: res.todos.length }), "", { category: "system", transient: true });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const revert = async () => {
    if (!undo || busy) return;
    setBusy(true);
    try {
      const res = await apiBatchUpdateTodos(undo.map((prev) => ({ id: prev.id, patch: revertPatchFrom(prev) })));
      applyServerTodos(res.todos);
      setUndo(null);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  if (!all.length && !undo) return <p className="rp-e">{t("todos.rp.dueEmpty")}</p>;

  const shown = sel === "late" ? (late?.todos ?? []) : sel ? (band.find((d) => d.dateKey === sel)?.todos ?? []) : all;
  const sub =
    sel === "late"
      ? t("todos.rp.subLate", { n: shown.length })
      : sel
        ? t("todos.rp.subDay", { date: fmtMonthDayShort(locale, sel), n: shown.length })
        : t("todos.rp.subWeek", { n: shown.length });

  return (
    <>
      <div className="rp-week" role="group" aria-label={t("todos.rp.weekAria")}>
        {band.map((d) => {
          const key = d.dateKey ?? "late";
          const n = d.todos.length;
          const cls = d.overdue ? "late" : d.dateKey === today ? "today" : "";
          return (
            <button
              key={key}
              type="button"
              className={cls}
              aria-pressed={sel === key}
              aria-label={t("todos.rp.dueCellAria", {
                date: d.dateKey ? fmtMonthDayShort(locale, d.dateKey) : t("todos.rp.late"),
                n,
              })}
              onClick={() => setSel((s) => (s === key ? null : key))}
            >
              <small>{d.dateKey ? formatKey(locale, d.dateKey, { weekday: "short" }) : t("todos.rp.late")}</small>
              <b>{d.dateKey ? fromDateKey(d.dateKey).getDate() : n}</b>
              <span aria-hidden="true">
                {Array.from({ length: Math.min(n, 3) }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <p className="rp-sub">{sub}</p>
      {late && (sel === "late" || sel === null) ? (
        <div className="rp-list">
          <button type="button" className="rp-a" disabled={busy} onClick={() => void moveLateToToday()}>
            {t("attention.moveToToday", { n: late.todos.length })}
          </button>
        </div>
      ) : null}
      {undo ? (
        <div className="rp-list">
          <span>{t("attention.undoHint", { n: undo.length })}</span>
          <button type="button" className="rp-a" disabled={busy} onClick={() => void revert()}>
            {t("common.undo")}
          </button>
        </div>
      ) : null}
      <div className="rp-list">
        {shown.length ? (
          shown.map((x) => {
            const tag = dueTag(x.dueDate!, today);
            return (
              <PanelRow
                key={x.id}
                todo={x}
                right={tag.label}
                whenText={tag.label}
                tone={tag.tone}
                onOpen={editor.openTodo}
                onPointerDown={drag.startMove}
              >
                <button
                  type="button"
                  className="rp-a"
                  aria-label={t("todos.rp.plus1Aria", { title: x.title })}
                  onClick={() => updateTodo(x.id, { dueDate: nextDay(x.dueDate!) })}
                >
                  {t("todos.rp.plus1")}
                </button>
              </PanelRow>
            );
          })
        ) : (
          <p className="rp-e">{t("todos.rp.dueDayEmpty")}</p>
        )}
      </div>
    </>
  );
}
