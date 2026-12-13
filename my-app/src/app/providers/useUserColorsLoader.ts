import { useCallback, useEffect, useMemo, useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { apiListTags, apiListUserCalendars } from "@/shared/api";
import { isLiveApi } from "@/shared/lib/serverFeatures";
import type { UserCalendarColor, UserColors } from "@/shared/lib/userColors";

/**
 * 태그·사용자 캘린더 색을 한 번 불러와 UserColorsProvider 에 넣을 값을 만든다.
 * 서버 전용 — mock/데모·로그아웃 상태에서는 빈 값(해시 색 그대로). 사용자 캘린더 목록은
 * 캘린더 사이드바·할 일 창·설정이 같이 읽는다(widgets/calendar-dashboard `useUserCalendars`).
 */
const EMPTY_TAGS: Record<string, string> = {};
const EMPTY_CALENDARS: UserCalendarColor[] = [];
const EMPTY_ORDER: string[] = [];

export function useUserColorsLoader(): UserColors {
  const enabled = isLiveApi();
  const { state } = useArchiveApp();
  const userId = state.currentUser?.id ?? null;
  // 불러온 값에 사용자 id 를 함께 둔다 — 계정이 바뀌면(다른 계정 로그인) 이전 사용자의 값을 바로 버린다.
  const [tagState, setTags] = useState<{ userId: string | null; map: Record<string, string>; order: string[] }>({
    userId: null,
    map: {},
    order: [],
  });
  const [calState, setCalendars] = useState<{ userId: string | null; list: UserCalendarColor[] }>({
    userId: null,
    list: [],
  });
  const tags = tagState.userId === userId ? tagState.map : EMPTY_TAGS;
  const tagOrder = tagState.userId === userId ? tagState.order : EMPTY_ORDER;
  const calendars = calState.userId === userId ? calState.list : EMPTY_CALENDARS;
  const [nonce, setNonce] = useState(0);
  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!enabled || !userId) return;
    let alive = true;
    apiListTags()
      .then((list) => {
        if (!alive) return;
        const map: Record<string, string> = {};
        for (const t of list) if (t.color) map[t.name] = t.color;
        setTags({ userId, map, order: list.map((t) => t.name) });
      })
      .catch(() => {
        /* 해시 색으로 둔다 */
      });
    apiListUserCalendars()
      .then((list) => {
        if (alive)
          setCalendars({
            userId,
            list: list.map((c) => ({ ...c })),
          });
      })
      .catch(() => {
        /* 캘린더 색 없이 */
      });
    return () => {
      alive = false;
    };
  }, [enabled, userId, nonce]);

  const active = enabled && userId !== null;
  return useMemo(
    () => (active ? { tags, calendars, tagOrder, refresh } : { tags: {}, calendars: [], tagOrder: [], refresh }),
    [active, tags, calendars, tagOrder, refresh],
  );
}
