import { useEffect, useMemo, useState } from "react";
import type { Todo } from "@/entities/todo/model/types";
import { apiQueryTodos } from "@/shared/api";
import { useFeatureSource } from "@/shared/lib/serverFeatures";

/**
 * Google 캘린더로 보내기에 실패한 할 일(연동 문제 카드).
 * 실제 모드는 불러온 범위 밖의 것도 서버에서 읽는다(GET /todos?calendarPushStatus=failed).
 * 데모/mock 은 빈 목록(화면의 할 일에서만 찾는다). 불러온 범위 안 할 일은 호출부가 직접 본다.
 */
export function useFailedPush(todos: Todo[]): Todo[] {
  const source = useFeatureSource("overdueQuery");
  const [list, setList] = useState<Todo[]>([]);
  const sig = useMemo(() => todos.filter((t) => t.calendarPushStatus === "failed").map((t) => t.id).join("|"), [todos]);
  useEffect(() => {
    if (source !== "live") return;
    let alive = true;
    apiQueryTodos({ calendarPushStatus: "failed", size: 100 })
      .then((l) => alive && setList(l))
      .catch(() => alive && setList([]));
    return () => {
      alive = false;
    };
  }, [source, sig]);
  return source === "live" ? list : [];
}
