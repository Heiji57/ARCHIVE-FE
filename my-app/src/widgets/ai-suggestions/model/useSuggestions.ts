import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useTodayKey, useUserMinutes } from "@/app/providers/useToday";
import type { AiSuggestionActionCode } from "@/entities/ai/model/types";
import type { Todo } from "@/entities/todo/model/types";
import {
  apiApplyAiSuggestion,
  apiApplyAiSuggestions,
  apiDismissAiSuggestion,
  apiErrorMessageKey,
  apiListAiSuggestions,
  apiUndoAiSuggestion,
  apiUndoAiSuggestions,
  isApiError,
} from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import { useFeatureSource } from "@/shared/lib/serverFeatures";
import { setCalendarOverlay } from "@/widgets/calendar-dashboard";
import { DEMO_SUGGESTIONS, type AiSuggestion } from "./demoSuggestions";
import { dropUndone, fromServer, isStillOpen, missedToMove, slotPassed } from "./suggestionView";

const OVERLAY_ID = "ai-suggestions";

function suggestionToTodo(s: AiSuggestion): Todo {
  return {
    id: `sug-${s.id}`,
    title: s.title,
    completed: false,
    dateKey: s.dateKey,
    createdAt: new Date().toISOString(),
    completedAt: null,
    status: "not-start",
    description: s.reason,
    startTime: s.startTime,
    endTime: s.endTime,
    calendarLinked: false,
    calendarPushStatus: null,
    isVirtual: true,
    seriesId: null,
    originalDateKey: null,
    recurrenceRule: null,
    tags: [],
    dueDate: null,
  };
}

export function useSuggestions(open: boolean) {
  const source = useFeatureSource("ai");
  const aiOn = source !== "off";
  const { t } = useTranslation();
  const { state, refreshTodos } = useArchiveApp();
  const todayKey = useTodayKey();
  const timeZone = state.currentUser?.timezone ?? undefined;
  const [applied, setApplied] = useState<Set<string>>(new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [live, setLive] = useState<AiSuggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** "전부 오늘로"로 한 번에 옮긴 추천 id. */
  const [moved, setMoved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const loadedDay = useRef<string | null>(null);
  const now = useUserMinutes();
  /** 추천을 읽는 사이에 적용한 것도 잃지 않게 지금 값을 본다. */
  const appliedRef = useRef(applied);
  useEffect(() => {
    appliedRef.current = applied;
  }, [applied]);
  /** 시각이 지나 다시 읽은 추천들. 같은 이유로 두 번 읽지 않는다. */
  const reloadedFor = useRef("");
  /** 적용하기 전 그 할 일이 있던 날짜. 되돌리면 그 날짜도 다시 읽어야 화면에 돌아온다. */
  const fromDates = useRef(new Map<string, string>());

  const fail = useCallback(
    (e: unknown) => {
      const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
      setError(key ? t(key) : t("auth.error.network"));
    },
    [t],
  );

  /** 추천을 읽는다. 이 화면에서 적용한 것은 응답에 없어도 남겨 되돌릴 수 있게 한다. */
  const load = useCallback(
    async (reset = false) => {
      const list = await apiListAiSuggestions(todayKey);
      if (loadedDay.current !== todayKey) return; // 읽는 사이 날짜가 바뀌었다
      const next = list.filter((s) => s.status !== "dismissed").map((s) => fromServer(s, todayKey, timeZone));
      const keep = reset ? new Set<string>() : appliedRef.current;
      setLive((prev) => {
        const mine = (prev ?? []).filter((s) => keep.has(s.id));
        return [...mine, ...next.filter((s) => !mine.some((x) => x.id === s.id))];
      });
      setApplied(new Set([...keep, ...list.filter((s) => s.status === "applied").map((s) => s.id)]));
    },
    [todayKey, timeZone],
  );

  // 실제 모드: 패널을 열 때 오늘의 추천을 읽는다(GET /ai/suggestions). 날짜가 바뀌면 새로 읽는다.
  useEffect(() => {
    if (source !== "live" || !open || loadedDay.current === todayKey) return;
    loadedDay.current = todayKey;
    load(true)
      .then(() => {
        setMoved([]);
        setError(null);
      })
      .catch((e) => {
        if (loadedDay.current !== todayKey) return;
        setLive([]);
        fail(e);
        loadedDay.current = null;
      });
  }, [source, open, todayKey, load, fail]);

  const visible = useMemo(() => {
    const items = source === "demo" ? DEMO_SUGGESTIONS : (live ?? []);
    return items.filter(
      (s) =>
        !dismissed.has(s.id) && (source === "demo" || applied.has(s.id) || isStillOpen(s, state.todos, todayKey)),
    );
  }, [source, live, dismissed, applied, state.todos, todayKey]);

  // 패널을 열어 둔 사이 추천한 시각이 지나면 새 칸을 받는다. 지난 칸은 눌러도 서버가 거절한다.
  const passed = visible
    .filter((s) => !applied.has(s.id) && slotPassed(s, now))
    .map((s) => `${s.id}@${s.startTime}`)
    .join();
  useEffect(() => {
    if (source !== "live" || !open || busy || !passed || reloadedFor.current === passed) return;
    reloadedFor.current = passed;
    load().catch(() => undefined);
  }, [source, open, busy, passed, load]);

  useEffect(() => {
    if (!aiOn || !open) {
      setCalendarOverlay(OVERLAY_ID, null);
      return;
    }
    const overlayItems = visible
      .filter((s) => !applied.has(s.id) && s.startTime && s.endTime)
      .map((s) => ({ key: s.id, todo: suggestionToTodo(s) }));
    setCalendarOverlay(OVERLAY_ID, overlayItems);
    return () => {
      setCalendarOverlay(OVERLAY_ID, null);
    };
  }, [aiOn, open, visible, applied]);

  /** 서버를 바꾸는 동작 하나. 도는 동안 버튼을 막고, 실패하면 이유를 보이고 추천을 다시 읽는다. */
  const run = useCallback(
    async (job: () => Promise<void>) => {
      setError(null);
      setBusy(true);
      try {
        await job();
      } catch (e) {
        fail(e);
        // 다른 곳에서 할 일이 바뀌었을 수 있다. 다시 못 읽으면 지금 목록을 그대로 둔다.
        if (isApiError(e)) await load().catch(() => undefined);
      } finally {
        setBusy(false);
      }
    },
    [fail, load],
  );

  const applyMany = useCallback(
    (targets: AiSuggestion[], actionCode: string) => {
      const ids = targets.map((s) => s.id);
      if (source !== "live") {
        setApplied((prev) => new Set([...prev, ...ids]));
        return Promise.resolve();
      }
      for (const s of targets) {
        const at = state.todos.find((x) => x.id === s.todoId)?.dateKey;
        if (at) fromDates.current.set(s.id, at);
      }
      // 버튼 순서가 학습으로 바뀔 수 있어 위치가 아니라 code 로 적용한다.
      const code = actionCode as AiSuggestionActionCode;
      const request =
        ids.length === 1
          ? apiApplyAiSuggestion(ids[0], code).then((r) => ({ suggestions: [r.suggestion], todoIds: [r.todoId] }))
          : apiApplyAiSuggestions(ids, code);
      return request.then(({ suggestions, todoIds }) => {
        setApplied((prev) => new Set([...prev, ...ids]));
        // 습관 추천은 적용해야 할 일이 생긴다. 되돌릴 때 찾을 수 있게 id 를 적어 둔다.
        const newIds = new Map(ids.map((id, i) => [id, todoIds[i]]));
        setLive((prev) => prev?.map((s) => (newIds.has(s.id) ? { ...s, todoId: newIds.get(s.id) ?? s.todoId } : s)) ?? prev);
        const dateKeys = suggestions.flatMap((s) =>
          s.actions.flatMap((a) => (typeof a.patch["date_key"] === "string" ? [a.patch["date_key"]] : [])),
        );
        void refreshTodos({ dateKeys: [...dateKeys, ...targets.map((s) => s.dateKey)], todoIds: targets.flatMap((s) => s.todoId ?? []) });
      });
    },
    [source, state.todos, refreshTodos],
  );

  const undoMany = useCallback(
    (ids: string[]) => {
      const gone = new Set(ids);
      const done = () => {
        setApplied((prev) => new Set([...prev].filter((x) => !gone.has(x))));
        // 하나씩 되돌린 것도 묶음에서 뺀다. 남겨 두면 따로 다시 적용했을 때 "전부 오늘로" 수에 섞인다.
        setMoved((prev) => dropUndone(prev, gone));
      };
      if (source !== "live") {
        done();
        return Promise.resolve();
      }
      const targets = (live ?? []).filter((s) => gone.has(s.id));
      const request = ids.length === 1 ? apiUndoAiSuggestion(ids[0]) : apiUndoAiSuggestions(ids);
      return request.then(async () => {
        // 할 일을 먼저 맞춘 뒤 추천을 되살린다. 거꾸로면 아직 "오늘"에 있는 것으로 보여 추천이 잠깐 사라진다.
        await refreshTodos({
          dateKeys: targets.flatMap((s) => [s.dateKey, fromDates.current.get(s.id) ?? s.dateKey]),
          todoIds: targets.flatMap((s) => s.todoId ?? []),
        });
        setLive((prev) => prev?.map((s) => (gone.has(s.id) && s.kind === "habit" ? { ...s, todoId: null } : s)) ?? prev);
        done();
      });
    },
    [source, live, refreshTodos],
  );

  const apply = (id: string, actionCode: string) => {
    const target = visible.find((s) => s.id === id);
    if (target) void run(() => applyMany([target], actionCode));
  };

  /** 되돌리기. 적용 뒤 그 할 일을 또 고쳤으면 409 AI_SUGGESTION_STALE("이미 바뀐 할 일이라 되돌리지 않았어요"). */
  const undo = (id: string) => void run(() => undoMany([id]));

  const missed = missedToMove(visible, applied);
  const moveAll = () =>
    void run(async () => {
      await applyMany(missed, "to_today");
      setMoved(missed.map((s) => s.id));
    });
  const undoAll = () => void run(() => undoMany(moved));

  const dismiss = useCallback(
    (id: string) => {
      setDismissed((prev) => new Set([...prev, id]));
      if (source === "live") apiDismissAiSuggestion(id, "not_now").catch(fail);
    },
    [source, fail],
  );

  return {
    items: visible,
    applied,
    aiOn,
    loading: source === "live" && live === null,
    error,
    busy,
    apply,
    undo,
    dismiss,
    missedCount: missed.length,
    movedCount: moved.length,
    moveAll,
    undoAll,
  };
}
