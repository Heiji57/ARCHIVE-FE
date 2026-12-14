import { useCallback, useSyncExternalStore } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { apiCreateUserCalendar, apiDeleteUserCalendar, apiErrorMessageKey, apiUpdateUserCalendar, isApiError } from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import { useUserColors } from "@/shared/lib/userColors";
import { DEMO_TODO_CALENDAR, DEMO_USER_CALENDARS } from "@/entities/calendar/model/demo";
import { CALENDAR_COLORS, type CalendarColor, type UserCalendar } from "@/entities/calendar/model/types";
import type { Todo } from "@/entities/todo/model/types";
import { useFeatureSource } from "@/shared/lib/serverFeatures";
import { calendarFilterActions } from "./calendarFilter";

/**
 * 사용자 캘린더. 출처는 둘이다(useFeatureSource("userCalendars")).
 * - 데모: 데모 캘린더(개인, ARCHIVE 팀, 스터디)와 이 모듈의 화면 안 상태. 바꾼 것은 새로 고치면 사라진다.
 * - 실제 모드: GET/POST/PATCH/DELETE /calendars. 목록은 UserColorsProvider(app/providers/useUserColorsLoader)가
 *   한 번 불러 모두가 같이 읽고, 바꾼 뒤 refresh 로 다시 읽는다. 할 일은 todo.calendarId(null = 기본 캘린더).
 *   서버에는 "기본 캘린더 바꾸기"가 없다(api.yaml PATCH /calendars/{id}: name, color, sortOrder, pushToGoogle).
 */
interface Store {
  calendars: UserCalendar[];
  /** 할 일 id → 캘린더 id. 없으면 기본 캘린더. */
  assign: Record<string, string>;
}

let store: Store = { calendars: [...DEMO_USER_CALENDARS], assign: { ...DEMO_TODO_CALENDAR } };
const listeners = new Set<() => void>();
const emit = (next: Store) => {
  store = next;
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const calendarColorVar = (c: CalendarColor) => `var(--cal-${c})`;

const defaultOf = (cals: UserCalendar[]) => (cals.find((c) => c.isDefault) ?? cals[0])?.id ?? null;

export const userCalendarActions = {
  update(id: string, patch: Partial<Pick<UserCalendar, "name" | "color">>) {
    emit({ ...store, calendars: store.calendars.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  },
  setDefault(id: string) {
    emit({ ...store, calendars: store.calendars.map((c) => ({ ...c, isDefault: c.id === id })) });
  },
  /** 새 캘린더(쓰지 않은 색). 만든 id 를 돌려준다. */
  add(name: string): string {
    const used = new Set(store.calendars.map((c) => c.color));
    const color = CALENDAR_COLORS.find((c) => !used.has(c)) ?? CALENDAR_COLORS[0];
    const id = `cal-${Date.now().toString(36)}`;
    emit({
      ...store,
      calendars: [
        ...store.calendars,
        {
          id,
          name,
          color,
          sortOrder: store.calendars.length,
          isDefault: false,
          pushToGoogle: false,
          createdAt: new Date().toISOString(),
        },
      ],
    });
    return id;
  },
  /** 기본이 아닌 캘린더 삭제. 든 할 일은 기본 캘린더로 옮긴다. */
  remove(id: string) {
    const target = store.calendars.find((c) => c.id === id);
    if (!target || target.isDefault) return;
    const assign = Object.fromEntries(Object.entries(store.assign).filter(([, v]) => v !== id));
    emit({ calendars: store.calendars.filter((c) => c.id !== id), assign });
    calendarFilterActions.forgetCalendar(id);
  },
  assignTodo(todoId: string, calendarId: string) {
    emit({ ...store, assign: { ...store.assign, [todoId]: calendarId } });
  },
};

export interface UserCalendarsApi {
  /** 기능이 꺼져 있으면(mock) false 이고 calendars 는 빈 배열. */
  enabled: boolean;
  /** 데모(true)면 화면 안 상태, 실제 모드(false)면 서버. */
  demo: boolean;
  calendars: UserCalendar[];
  defaultId: string | null;
  /** 할 일이 든 캘린더. 기능이 꺼져 있으면 null. */
  calendarOf(todo: Pick<Todo, "id" | "seriesId"> & { calendarId?: string | null }): UserCalendar | null;
}

export function useUserCalendars(): UserCalendarsApi {
  const source = useFeatureSource("userCalendars");
  const { t } = useTranslation();
  const colors = useUserColors();
  const s = useSyncExternalStore(
    subscribe,
    () => store,
    () => store,
  );
  const live: UserCalendar[] =
    source === "live"
      ? colors.calendars.map((c) => ({
          ...c,
          color: (CALENDAR_COLORS as readonly string[]).includes(c.color) ? (c.color as CalendarColor) : "c1",
          // 기본 캘린더의 서버 이름은 고정 키(default) — 표시 이름은 로케일로 정한다.
          name: c.isDefault ? t("calendars.defaultName") : c.name,
        }))
      : [];
  const list = source === "live" ? live : source === "demo" ? s.calendars : [];
  const calendarOf = useCallback(
    (todo: Pick<Todo, "id" | "seriesId"> & { calendarId?: string | null }) => {
      if (source === "off") return null;
      if (source === "live") return live.find((c) => c.id === todo.calendarId) ?? live.find((c) => c.isDefault) ?? null;
      const id = s.assign[todo.id] ?? (todo.seriesId ? s.assign[todo.seriesId] : undefined) ?? defaultOf(s.calendars);
      return s.calendars.find((c) => c.id === id) ?? s.calendars.find((c) => c.isDefault) ?? null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- live 는 colors.calendars 가 바뀔 때만 달라진다
    [source, s, colors.calendars, t],
  );
  return { enabled: source !== "off", demo: source === "demo", calendars: list, defaultId: defaultOf(list), calendarOf };
}

export interface UserCalendarActions {
  /** 새 캘린더. 만든 id(실패하면 null). */
  add(name: string): Promise<string | null>;
  update(id: string, patch: Partial<Pick<UserCalendar, "name" | "color" | "pushToGoogle">>): Promise<void>;
  /** 데모만(서버에 기본 캘린더 바꾸기가 없다). */
  setDefault(id: string): void;
  remove(id: string): Promise<void>;
  /** 할 일을 캘린더로 옮긴다. */
  assignTodo(todoId: string, calendarId: string): void;
  /** 서버에서 기본 캘린더를 바꿀 수 있는지(데모만 true). */
  canSetDefault: boolean;
}

/** 사용자 캘린더 바꾸기. 실제 모드는 API 를 부르고 목록을 다시 읽는다(실패하면 안내만 띄운다). */
export function useUserCalendarActions(): UserCalendarActions {
  const source = useFeatureSource("userCalendars");
  const { t } = useTranslation();
  const { refresh } = useUserColors();
  const { updateTodo, pushNotification } = useArchiveApp();
  const { calendars } = useUserCalendars();
  const fail = useCallback(
    (e: unknown) => {
      const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
      pushNotification("warning", key ? t(key) : t("auth.error.network"), "", { category: "system", transient: true });
    },
    [pushNotification, t],
  );
  if (source !== "live") {
    return {
      add: async (name) => userCalendarActions.add(name),
      update: async (id, patch) => userCalendarActions.update(id, patch),
      setDefault: userCalendarActions.setDefault,
      remove: async (id) => userCalendarActions.remove(id),
      assignTodo: userCalendarActions.assignTodo,
      canSetDefault: true,
    };
  }
  const run = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      const r = await fn();
      refresh();
      return r;
    } catch (e) {
      fail(e);
      return null;
    }
  };
  return {
    add: async (name) => (await run(() => apiCreateUserCalendar({ name: name.trim() || t("cal.cm.newName") })))?.id ?? null,
    update: async (id, patch) => {
      await run(() => apiUpdateUserCalendar(id, patch));
    },
    setDefault: () => {},
    remove: async (id) => {
      await run(() => apiDeleteUserCalendar(id));
      // 지운 캘린더의 할 일은 서버가 기본 캘린더로 옮긴다 — 화면의 할 일도 맞춘다.
      calendarFilterActions.forgetCalendar(id);
    },
    assignTodo: (todoId, calendarId) => {
      const def = calendars.find((c) => c.isDefault)?.id;
      updateTodo(todoId, { calendarId: calendarId === def ? null : calendarId });
    },
    canSetDefault: false,
  };
}
