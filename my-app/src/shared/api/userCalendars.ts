/**
 * 사용자 캘린더 API (GET/POST /calendars, PATCH/DELETE /calendars/{id}).
 * Google Calendar 연결(/calendar/*)은 calendar.ts — 이름이 비슷하니 주의.
 * 에러: CALENDAR_NAME_DUPLICATE(409), CALENDAR_LIMIT_EXCEEDED, CALENDAR_DEFAULT_UNDELETABLE, CALENDAR_NOT_FOUND.
 */
import type { PaletteColor, UserCalendar } from "@/entities/calendar/model/types";
import { request } from "./client";
import type { components } from "./schema";

type CalendarResponse = components["schemas"]["CalendarResponse"];

function toUserCalendar(api: CalendarResponse): UserCalendar {
  return {
    id: api.id,
    name: api.name,
    color: api.color,
    sortOrder: api.sortOrder,
    isDefault: api.isDefault,
    pushToGoogle: api.pushToGoogle,
    createdAt: api.createdAt,
  };
}

export async function apiListUserCalendars(): Promise<UserCalendar[]> {
  const data = await request<CalendarResponse[] | null>("/calendars");
  return (data ?? []).map(toUserCalendar).sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function apiCreateUserCalendar(input: {
  name: string;
  color?: PaletteColor;
}): Promise<UserCalendar> {
  const res = await request<CalendarResponse>("/calendars", { method: "POST", body: input });
  return toUserCalendar(res);
}

export async function apiUpdateUserCalendar(
  id: string,
  patch: Partial<Pick<UserCalendar, "name" | "color" | "sortOrder" | "pushToGoogle">>,
): Promise<UserCalendar> {
  const res = await request<CalendarResponse>(`/calendars/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: patch,
  });
  return toUserCalendar(res);
}

export async function apiDeleteUserCalendar(id: string): Promise<void> {
  await request<null>(`/calendars/${encodeURIComponent(id)}`, { method: "DELETE" });
}
