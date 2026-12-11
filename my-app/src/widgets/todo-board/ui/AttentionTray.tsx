/**
 * "챙길 일" 트레이 — 할 일 화면 위쪽.
 *  - 지난 마감: GET /todos?overdue=true — 끝나지 않았고 coalesce(마감일, 날짜) < 오늘 (반복 가상 회차 제외)
 *    → 고른 할 일을 POST /todos/batch 로 한 번에 오늘로 옮기고, 응답 previous 로 되돌리기.
 *    하나라도 실패하면 아무것도 바뀌지 않고(TODO_BATCH_FAILED) 실패한 항목을 표시한다.
 *  - 동기화 실패: GET /todos?calendarPushStatus=failed (Google 로 보내지 못한 할 일)
 * 서버 전용 — mock/데모에서는 그리지 않는다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useServerFeature } from "@/app/providers/useServerFeature";
import { useTodayKey } from "@/app/providers/useToday";
import type { Todo } from "@/entities/todo/model/types";
import {
  apiBatchUpdateTodos,
  apiErrorMessageKey,
  apiQueryTodos,
  batchFailures,
  isApiError,
  revertPatchFrom,
} from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";

type Tab = "overdue" | "syncFailed";

/** 한 번에 불러오는 최대 건수. 더 있으면 "더 있음" 안내(보드에서 정리하면 다음 조회에 이어서 보인다). */
const PAGE_SIZE = 100;

export function AttentionTray() {
  const enabled = useServerFeature();
  if (!enabled) return null;
  return <AttentionTrayInner />;
}

function AttentionTrayInner() {
  const { t } = useTranslation();
  const { state, applyServerTodos, pushNotification } = useArchiveApp();
  const todayKey = useTodayKey();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("overdue");
  const [overdue, setOverdue] = useState<Todo[]>([]);
  const [syncFailed, setSyncFailed] = useState<Todo[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<Todo[] | null>(null);

  const [more, setMore] = useState({ overdue: false, syncFailed: false });

  const load = useCallback(() => {
    // 101번째 항목(page=101, size=1)이 있는지로 "더 있음"을 판단한다.
    const probe = (q: { overdue?: boolean; calendarPushStatus?: "failed" }) =>
      apiQueryTodos({ ...q, page: PAGE_SIZE + 1, size: 1 })
        .then((x) => x.length > 0)
        .catch(() => false);
    void apiQueryTodos({ overdue: true, size: PAGE_SIZE })
      .then(async (list) => {
        setOverdue(list);
        const has = list.length >= PAGE_SIZE ? await probe({ overdue: true }) : false;
        setMore((m) => ({ ...m, overdue: has }));
      })
      .catch(() => setOverdue([]));
    void apiQueryTodos({ calendarPushStatus: "failed", size: PAGE_SIZE })
      .then(async (list) => {
        setSyncFailed(list);
        const has = list.length >= PAGE_SIZE ? await probe({ calendarPushStatus: "failed" }) : false;
        setMore((m) => ({ ...m, syncFailed: has }));
      })
      .catch(() => setSyncFailed([]));
  }, []);

  useEffect(() => {
    load();
  }, [load, todayKey]);

  // 보드에서 할 일을 지우면(로컬 할 일 수가 줄면) 목록을 다시 읽는다 — 이 목록의 항목은
  // 보드에 안 보이는 날짜일 수 있어 로컬 목록에 없는 것만으로는 삭제를 알 수 없다.
  const todoCount = state.todos.length;
  const prevCount = useRef(todoCount);
  useEffect(() => {
    if (todoCount < prevCount.current) load();
    prevCount.current = todoCount;
  }, [todoCount, load]);

  // 보드에서 방금 끝낸(또는 지운) 할 일은 다음 조회 전에도 목록에서 뺀다.
  const localStatus = new Map(state.todos.map((x) => [x.id, x.status]));
  const overdueOpen = overdue.filter((x) => localStatus.get(x.id) !== "done");
  const total = overdueOpen.length + syncFailed.length;
  if (total === 0 && !undo) return null;

  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const errorText = (e: unknown) => {
    const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
    return key ? t(key) : t("auth.error.network");
  };

  const failureText = (code: string) => {
    const key = apiErrorMessageKey(code);
    return key ? t(key) : code;
  };

  const moveToToday = async () => {
    const targets = overdueOpen.filter((x) => selected.has(x.id));
    if (targets.length === 0) return;
    setBusy(true);
    setError(null);
    setFailed(new Map());
    try {
      const res = await apiBatchUpdateTodos(
        // 마감일이 있는 할 일은 마감일도 오늘로(백엔드 추천 to_today 와 같은 방식). 되돌리기는 previous 로 복원.
        targets.map((x) => ({
          id: x.id,
          patch: {
            recurrence_scope: "this",
            date_key: todayKey,
            ...(x.dueDate ? { due_date_key: todayKey } : {}),
          },
        })),
      );
      applyServerTodos(res.todos);
      setUndo(res.previous);
      setSelected(new Set());
      pushNotification("success", t("attention.moved", { n: res.todos.length }), "", {
        transient: true,
      });
      load();
    } catch (e) {
      // 전부 롤백 — 아무것도 바뀌지 않았다. 실패한 항목만 표시한다.
      const failures = isApiError(e) ? batchFailures(e) : [];
      setFailed(new Map(failures.map((f) => [f.id, f.code])));
      setError(errorText(e));
      load(); // 그사이 바뀐 항목이 있을 수 있으니 목록을 다시 맞춘다.
    } finally {
      setBusy(false);
    }
  };

  const revert = async () => {
    if (!undo) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiBatchUpdateTodos(
        undo.map((prev) => ({ id: prev.id, patch: revertPatchFrom(prev) })),
      );
      applyServerTodos(res.todos);
      setUndo(null);
      load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const list = tab === "overdue" ? overdueOpen : syncFailed;
  const hasMore = tab === "overdue" ? more.overdue : more.syncFailed;

  return (
    <section className="attention-tray" aria-label={t("attention.title")}>
      <button
        type="button"
        className="attention-head"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <AlertTriangle size={14} />
        <span>{t("attention.title")}</span>
        <span className="manage-badge">{total}</span>
      </button>
      {undo ? (
        <div className="manage-row">
          <span className="manage-meta">{t("attention.undoHint", { n: undo.length })}</span>
          <button type="button" className="btn btn-utility" disabled={busy} onClick={() => void revert()}>
            {t("common.undo")}
          </button>
        </div>
      ) : null}
      {open ? (
        <div className="attention-body">
          <div className="setting-seg" role="tablist">
            <button
              type="button"
              role="tab"
              className="setting-seg-btn"
              data-active={tab === "overdue"}
              aria-selected={tab === "overdue"}
              onClick={() => setTab("overdue")}
            >
              {t("attention.tab.overdue", { n: overdueOpen.length })}
            </button>
            <button
              type="button"
              role="tab"
              className="setting-seg-btn"
              data-active={tab === "syncFailed"}
              aria-selected={tab === "syncFailed"}
              onClick={() => setTab("syncFailed")}
            >
              {t("attention.tab.syncFailed", { n: syncFailed.length })}
            </button>
          </div>
          {list.length === 0 ? <p className="manage-meta">{t("common.empty")}</p> : null}
          {list.map((todo) => (
            <div key={todo.id} className="manage-row" data-failed={failed.has(todo.id) || undefined}>
              {tab === "overdue" ? (
                <input
                  type="checkbox"
                  aria-label={todo.title}
                  checked={selected.has(todo.id)}
                  onChange={() => toggle(todo.id)}
                />
              ) : null}
              <span className="manage-title">{todo.title}</span>
              <span className="manage-meta">
                {tab === "overdue" ? t("attention.due", { date: todo.dueDate ?? todo.dateKey }) : todo.dateKey}
              </span>
              {failed.has(todo.id) ? (
                <span className="profile-error">{failureText(failed.get(todo.id) ?? "")}</span>
              ) : null}
            </div>
          ))}
          {hasMore ? <p className="manage-meta">{t("attention.more", { n: PAGE_SIZE })}</p> : null}
          {tab === "overdue" && overdueOpen.length > 0 ? (
            <div className="manage-row">
              <button
                type="button"
                className="btn btn-utility"
                onClick={() =>
                  setSelected(
                    selected.size === overdueOpen.length ? new Set() : new Set(overdueOpen.map((x) => x.id)),
                  )
                }
              >
                {selected.size === overdueOpen.length ? t("attention.selectNone") : t("attention.selectAll")}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || selected.size === 0}
                onClick={() => void moveToToday()}
              >
                {t("attention.moveToToday", { n: selected.size })}
              </button>
            </div>
          ) : null}
          {error ? (
            <p className="profile-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
