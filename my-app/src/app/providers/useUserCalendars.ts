import { useEffect, useState } from "react";
import { useServerFeature } from "@/app/providers/useServerFeature";
import type { UserCalendar } from "@/entities/calendar/model/types";
import { apiListUserCalendars } from "@/shared/api";

/**
 * 사용자 캘린더 목록(GET /calendars). 할 일 상세의 캘린더 선택에 쓴다.
 * 서버 전용 — mock/데모에서는 빈 목록(선택 칸을 숨긴다).
 * 캘린더 설정을 바꾼 뒤 상세 패널을 다시 열면 새로 불러온다.
 */
export function useUserCalendars(): UserCalendar[] {
  const enabled = useServerFeature();
  const [items, setItems] = useState<UserCalendar[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    apiListUserCalendars()
      .then((list) => {
        if (alive) setItems(list);
      })
      .catch(() => {
        /* 선택 칸만 숨긴다 */
      });
    return () => {
      alive = false;
    };
  }, [enabled]);
  return enabled ? items : [];
}
