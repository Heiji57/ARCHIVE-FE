/**
 * 서버에 저장된 사용자 색(태그 GET /todos/tags, 사용자 캘린더 GET /calendars)을 화면 전체에 전한다.
 * 값은 앱 레이어(useUserColorsLoader)가 채운다. Provider 밖·mock 에서는 빈 값 → 기존 해시 색.
 */
import { createContext, useContext, type ReactNode } from "react";

export interface UserCalendarColor {
  id: string;
  name: string;
  /** c1~c8 */
  color: string;
  isDefault: boolean;
  sortOrder: number;
  /** 이 캘린더의 할 일을 Google 캘린더로 자동으로 보낼지(설정에서 자동 보내기를 켰을 때). */
  pushToGoogle: boolean;
  createdAt: string;
}

export interface UserColors {
  /** 태그 이름 → 색 코드(c1~c8). 지정 안 된 태그는 없음. */
  tags: Record<string, string>;
  calendars: UserCalendarColor[];
  /** 태그 이름을 서버 순서(설정 > 태그 관리에서 정한 순서)대로. */
  tagOrder: string[];
  /** 태그·캘린더 설정을 바꾼 뒤 다시 불러온다. */
  refresh: () => void;
}

const EMPTY: UserColors = { tags: {}, calendars: [], tagOrder: [], refresh: () => {} };
const UserColorsContext = createContext<UserColors>(EMPTY);

export function UserColorsProvider({ value, children }: { value: UserColors; children: ReactNode }) {
  return <UserColorsContext.Provider value={value}>{children}</UserColorsContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- Provider 와 짝인 훅
export function useUserColors(): UserColors {
  return useContext(UserColorsContext);
}
