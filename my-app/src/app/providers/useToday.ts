import { useEffect, useState } from "react";
import { DEMO_ANCHOR_DATE_KEY, DEMO_NOW_MINUTES } from "@/app/config/demo";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { todayKeyInTz } from "@/shared/lib/date";
import { minutesInTz } from "@/shared/lib/dayPart";

/**
 * 현재 사용자 기준 "오늘"의 dateKey.
 *  - 데모 모드: 시드 데이터가 정렬된 앵커 날짜
 *  - 실제 사용자: user.timezone 기준 오늘 (브라우저 로컬 아님)
 */
export function useTodayKey(): string {
  const { state, isDemo } = useArchiveApp();
  if (isDemo) return DEMO_ANCHOR_DATE_KEY;
  return todayKeyInTz(state.currentUser?.timezone ?? undefined);
}

const clockMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

/**
 * 지금 시각(자정 기준 분). 1분마다 갱신. 데모 모드는 시안과 같은 고정 시각(오후 2시 20분).
 * 캘린더 지금 선, 오른쪽 패널 하루 탭이 쓴다.
 */
export function useNowMinutes(): number {
  const { isDemo } = useArchiveApp();
  const [now, setNow] = useState(clockMinutes);
  useEffect(() => {
    if (isDemo) return;
    const id = window.setInterval(() => setNow(clockMinutes()), 60_000);
    return () => window.clearInterval(id);
  }, [isDemo]);
  return isDemo ? DEMO_NOW_MINUTES : now;
}

/**
 * 사용자 시간대의 지금 시각(자정 기준 분). 1분마다, 그리고 다른 탭에 있다가 돌아왔을 때 갱신한다.
 * 배경의 때(아침·낮·저녁·밤)가 쓴다. 데모 모드는 고정 시각.
 */
export function useUserMinutes(): number {
  const { state, isDemo } = useArchiveApp();
  const tz = state.currentUser?.timezone;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (isDemo) return;
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [isDemo]);
  return isDemo ? DEMO_NOW_MINUTES : minutesInTz(new Date(now), tz);
}
