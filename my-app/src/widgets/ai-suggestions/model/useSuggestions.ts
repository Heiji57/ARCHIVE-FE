import { useCallback, useEffect, useRef, useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useTodayKey } from "@/app/providers/useToday";
import type { AiSuggestion as ServerSuggestion, AiSuggestionActionCode } from "@/entities/ai/model/types";
import type { Todo } from "@/entities/todo/model/types";
import {
  apiApplyAiSuggestion,
  apiDismissAiSuggestion,
  apiErrorMessageKey,
  apiListAiSuggestions,
  apiUndoAiSuggestion,
  isApiError,
} from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import { useFeatureSource } from "@/shared/lib/serverFeatures";
import { setCalendarOverlay } from "@/widgets/calendar-dashboard";
import { DEMO_SUGGESTIONS, type AiSuggestion } from "./demoSuggestions";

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

/** 서버 추천 → 화면 모양. 시간 칸(slot)이 있으면 캘린더 흐린 칸으로도 보인다. */
function fromServer(s: ServerSuggestion, todayKey: string): AiSuggestion {
  const patchDate = s.actions.map((a) => a.patch["date_key"]).find((d): d is string => typeof d === "string");
  return {
    id: s.id,
    kind: s.kind,
    todoId: s.todoId,
    title: s.title,
    reason: s.reason,
    learned: s.learned,
    dateKey: s.slot ? s.slot.start.slice(0, 10) : (patchDate ?? todayKey),
    startTime: s.slot?.start ?? null,
    endTime: s.slot?.end ?? null,
    actions: s.actions.map((a) => ({ code: a.code, label: a.label, patch: {} })),
  };
}

export function useSuggestions(open: boolean) {
  const source = useFeatureSource("ai");
  const aiOn = source !== "off";
  const { t } = useTranslation();
  const { refreshTodos } = useArchiveApp();
  const todayKey = useTodayKey();
  const [applied, setApplied] = useState<Set<string>>(new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [live, setLive] = useState<AiSuggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  // 실제 모드: 패널을 처음 열 때 오늘의 추천을 읽는다(GET /ai/suggestions). 이미 적용한 것도 status 로 온다.
  useEffect(() => {
    if (source !== "live" || !open || loaded.current) return;
    loaded.current = true;
    apiListAiSuggestions(todayKey)
      .then((list) => {
        setLive(list.filter((s) => s.status !== "dismissed").map((s) => fromServer(s, todayKey)));
        setApplied(new Set(list.filter((s) => s.status === "applied").map((s) => s.id)));
      })
      .catch((e) => {
        setLive([]);
        const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
        setError(key ? t(key) : t("auth.error.network"));
        loaded.current = false;
      });
  }, [source, open, todayKey, t]);

  const items = source === "demo" ? DEMO_SUGGESTIONS : (live ?? []);
  const visible = items.filter((s) => !dismissed.has(s.id));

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

  const fail = useCallback(
    (e: unknown) => {
      const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
      setError(key ? t(key) : t("auth.error.network"));
    },
    [t],
  );

  const apply = useCallback(
    (id: string, actionCode: string) => {
      if (source !== "live") {
        setApplied((prev) => new Set([...prev, id]));
        return;
      }
      setError(null);
      // 버튼 순서가 학습으로 바뀔 수 있어 위치가 아니라 code 로 적용한다.
      apiApplyAiSuggestion(id, actionCode as AiSuggestionActionCode)
        .then(({ suggestion, todoId }) => {
          setApplied((prev) => new Set([...prev, id]));
          const dk = suggestion.actions.flatMap((a) => (typeof a.patch["date_key"] === "string" ? [a.patch["date_key"] as string] : []));
          void refreshTodos({ dateKeys: dk, todoIds: [todoId] });
        })
        .catch(fail);
    },
    [source, refreshTodos, fail],
  );

  /** 되돌리기 — 적용 뒤 그 할 일을 또 고쳤으면 409 AI_SUGGESTION_STALE("이미 바뀐 할 일이라 되돌리지 않았어요"). */
  const undo = useCallback(
    (id: string) => {
      if (source !== "live") {
        setApplied((prev) => new Set([...prev].filter((x) => x !== id)));
        return;
      }
      setError(null);
      const todoId = live?.find((s) => s.id === id)?.todoId ?? null;
      apiUndoAiSuggestion(id)
        .then(() => {
          setApplied((prev) => new Set([...prev].filter((x) => x !== id)));
          if (todoId) void refreshTodos({ todoIds: [todoId] });
        })
        .catch(fail);
    },
    [source, live, refreshTodos, fail],
  );

  const dismiss = useCallback(
    (id: string) => {
      setDismissed((prev) => new Set([...prev, id]));
      if (source === "live") apiDismissAiSuggestion(id, "not_now").catch(fail);
    },
    [source, fail],
  );

  return { items: visible, applied, aiOn, loading: source === "live" && live === null, error, apply, undo, dismiss };
}
