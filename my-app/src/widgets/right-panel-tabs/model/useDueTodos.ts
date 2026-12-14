import { useEffect, useMemo, useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useTodayKey } from "@/app/providers/useToday";
import type { Todo } from "@/entities/todo/model/types";
import { apiQueryTodos } from "@/shared/api";
import { addDays, fromDateKey, toDateKey } from "@/shared/lib/date";
import { useFeatureSource } from "@/shared/lib/serverFeatures";

/**
 * 마감 탭이 계산에 쓰는 할 일.
 * - 데모: 화면 안 상태(state.todos).
 * - 실제 모드: 불러온 범위(state.todos) 밖의 지난 마감과 앞으로 7일 마감도 서버에서 읽는다
 *   (GET /todos?overdue=true, ?due=<오늘>..<7일 뒤>). 지난 마감·마감 조회는 반복 일정의 가상 회차를 펼치지 않는다.
 * 읽은 결과는 state.todos 와 id 로 합쳐(서버 값 우선) 할 일 창·끌어 놓기가 그대로 동작한다.
 * 마감·상태·날짜가 바뀌면 다시 읽는다.
 */
/** 같은 조건의 조회를 한 번만 보낸다(탭 글자 숫자·표시·본문이 같이 쓴다). */
let inflight: { key: string; at: number; promise: Promise<Todo[]> } | null = null;
function loadDue(key: string, today: string): Promise<Todo[]> {
  if (inflight && inflight.key === key && Date.now() - inflight.at < 5000) return inflight.promise;
  const end = toDateKey(addDays(fromDateKey(today), 6));
  const promise = Promise.all([
    apiQueryTodos({ overdue: true, size: 100 }),
    apiQueryTodos({ due: `${today}..${end}`, size: 100 }),
  ]).then(([late, week]) => [...late, ...week]);
  inflight = { key, at: Date.now(), promise };
  return promise;
}

export function useDueTodos(): Todo[] {
  const source = useFeatureSource("overdueQuery");
  const { state } = useArchiveApp();
  const today = useTodayKey();
  const [fetched, setFetched] = useState<Todo[]>([]);
  // 마감 관련 필드가 바뀌었을 때만 다시 읽는다(제목 입력마다 읽지 않게).
  const sig = useMemo(
    () => state.todos.map((t) => `${t.id}:${t.dueDate ?? ""}:${t.status}:${t.dateKey}`).join("|"),
    [state.todos],
  );

  useEffect(() => {
    if (source !== "live") return;
    let alive = true;
    loadDue(`${today}|${sig}`, today)
      .then((list) => {
        if (alive) setFetched(list);
      })
      .catch(() => {
        /* 불러온 범위 안에서만 보인다 */
      });
    return () => {
      alive = false;
    };
  }, [source, today, sig]);

  return useMemo(() => {
    if (source !== "live" || fetched.length === 0) return state.todos;
    const byId = new Map(state.todos.map((t) => [t.id, t]));
    // 로컬 상태가 더 새로울 수 있어(방금 고침) 이미 있는 할 일은 로컬을 우선한다. 없는 것만 더한다.
    for (const t of fetched) if (!byId.has(t.id)) byId.set(t.id, t);
    return [...byId.values()];
  }, [source, fetched, state.todos]);
}
