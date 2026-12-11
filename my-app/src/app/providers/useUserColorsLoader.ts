import { useCallback, useEffect, useMemo, useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useServerFeature } from "@/app/providers/useServerFeature";
import { apiListTags, apiListUserCalendars } from "@/shared/api";
import type { UserCalendarColor, UserColors } from "@/shared/lib/userColors";

/**
 * 태그·사용자 캘린더 색을 한 번 불러와 UserColorsProvider 에 넣을 값을 만든다.
 * 서버 전용 — mock/데모·로그아웃 상태에서는 빈 값(해시 색 그대로).
 */
export function useUserColorsLoader(): UserColors {
  const enabled = useServerFeature();
  const { state } = useArchiveApp();
  const userId = state.currentUser?.id ?? null;
  const [tags, setTags] = useState<Record<string, string>>({});
  const [calendars, setCalendars] = useState<UserCalendarColor[]>([]);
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
        setTags(map);
      })
      .catch(() => {
        /* 해시 색으로 둔다 */
      });
    apiListUserCalendars()
      .then((list) => {
        if (alive)
          setCalendars(
            list.map((c) => ({ id: c.id, name: c.name, color: c.color, isDefault: c.isDefault })),
          );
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
    () => (active ? { tags, calendars, refresh } : { tags: {}, calendars: [], refresh }),
    [active, tags, calendars, refresh],
  );
}
