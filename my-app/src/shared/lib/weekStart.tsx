/**
 * 사용자 주 시작 요일(SettingsResponse.weekStart)을 하위 레이어(entities·shared UI)까지 전한다.
 * 앱 상태를 볼 수 없는 공용 컴포넌트(날짜 선택기 등)가 쓴다. Provider 밖에서는 월요일.
 */
import { createContext, useContext, type ReactNode } from "react";
import type { WeekStartDay } from "./date";

const WeekStartContext = createContext<WeekStartDay>("mon");

export function WeekStartProvider({ value, children }: { value: WeekStartDay; children: ReactNode }) {
  return <WeekStartContext.Provider value={value}>{children}</WeekStartContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- Provider 와 짝인 훅
export function useWeekStart(): WeekStartDay {
  return useContext(WeekStartContext);
}
