/** 유저 설정 도메인 API. */
import type { AppSettings } from "@/app/model/settings";
import type { User } from "@/entities/user/model/types";
import { request } from "./client";
import { toSettings, toUser } from "./mappers";
import type { components } from "./schema";

type SettingsResponse = components["schemas"]["SettingsResponse"];
type UserResponse = components["schemas"]["UserResponse"];

export async function apiGetSettings(): Promise<AppSettings> {
  const res = await request<SettingsResponse>("/settings");
  return toSettings(res);
}

type Schemas = components["schemas"];

/**
 * 설정 섹션별 PATCH (api.yaml — `PUT /settings` 는 삭제됨).
 * 보낸 필드만 바뀌므로, patch 에 든 필드가 속한 섹션에만 요청을 보낸다.
 * FE 전용 필드(todoBoardRange·spellCheck·lastScheduleCheckAt)는 보내지 않는다.
 * 여러 섹션이 바뀌었으면 섹션마다 한 번씩 보내고, 마지막 응답의 전체 설정을 돌려준다.
 */
export async function apiPatchSettings(
  patch: Partial<AppSettings>,
): Promise<AppSettings | null> {
  const general: Schemas["PatchGeneralSettingsRequest"] = {};
  if (patch.locale !== undefined) general.locale = patch.locale;
  if (patch.weekStart !== undefined) general.weekStart = patch.weekStart;
  if (patch.uiPreferences !== undefined) general.uiPreferences = patch.uiPreferences;

  const work: Schemas["PatchWorkSettingsRequest"] = {};
  if (patch.workSchedule !== undefined) work.workSchedule = patch.workSchedule;
  if (patch.defaultTodoMinutes !== undefined)
    work.defaultTodoMinutes = patch.defaultTodoMinutes;
  if (patch.dayEndReminder !== undefined) work.dayEndReminder = patch.dayEndReminder;

  const autoSummary: Schemas["PatchAutoSummarySettingsRequest"] = {};
  if (patch.autoSummary !== undefined) {
    autoSummary.autoSummaryWeekly = patch.autoSummary.weekly;
    autoSummary.autoSummaryMonthly = patch.autoSummary.monthly;
    autoSummary.autoSummaryYearly = patch.autoSummary.yearly;
  }

  const notifications: Schemas["PatchNotificationSettingsRequest"] = {};
  if (patch.notificationRetentionDays !== undefined)
    notifications.notificationRetentionDays = patch.notificationRetentionDays;
  if (patch.notificationPrefs !== undefined)
    notifications.notificationPrefs = patch.notificationPrefs;
  if (patch.quietHours !== undefined) notifications.quietHours = patch.quietHours;
  if (patch.emailDigest !== undefined) notifications.emailDigest = patch.emailDigest;

  const calendar: Schemas["PatchCalendarSettingsRequest"] = {};
  if (patch.calendarAutoPushTodo !== undefined)
    calendar.calendarAutoPushTodo = patch.calendarAutoPushTodo;
  if (patch.calendarAutoDeleteTodo !== undefined)
    calendar.calendarAutoDeleteTodo = patch.calendarAutoDeleteTodo;

  const sections: Array<[string, object]> = [
    ["/settings/general", general],
    ["/settings/work", work],
    ["/settings/auto-summary", autoSummary],
    ["/settings/notifications", notifications],
    ["/settings/calendar", calendar],
  ];
  let last: SettingsResponse | null = null;
  for (const [path, body] of sections) {
    if (Object.keys(body).length === 0) continue;
    last = await request<SettingsResponse>(path, { method: "PATCH", body });
  }
  return last ? toSettings(last) : null;
}

/** push target 저장소 변경 — PATCH /settings/github (다른 섹션은 그대로). */
export async function apiSetPushTarget(repositoryId: string | null): Promise<void> {
  const body: Schemas["PatchGitHubSettingsRequest"] = {
    pushTargetRepositoryId: repositoryId,
  };
  await request<SettingsResponse>("/settings/github", { method: "PATCH", body });
}

/** 주간 이메일 구독 해지 (메일 링크의 서명 토큰, 로그인 불필요). */
export async function apiUnsubscribeEmailDigest(token: string): Promise<void> {
  await request<null>("/settings/email-digest/unsubscribe", {
    method: "POST",
    auth: false,
    retryOn401: false,
    body: { token },
  });
}

/**
 * 국가 변경.
 * - 단일 tz 국가: timezone 생략 가능 (서버가 자동 결정)
 * - 다중 tz 국가: timezone 필수 (IANA identifier)
 */
export async function apiUpdateCountry(
  country: string,
  timezone: string | null,
  opts: { displayName?: string | null } = {},
): Promise<User> {
  const body: Record<string, string> = { country };
  if (timezone) body.timezone = timezone;

  const res = await request<UserResponse>("/settings/country", {
    method: "PATCH",
    body,
  });
  return toUser(res, opts);
}

/**
 * 국가의 IANA timezone 목록 + 다중 tz 여부 조회.
 * FE 가 국가 선택 시 호출해 timezone 드롭다운을 채운다.
 */
export async function apiGetCountryTimezones(code: string): Promise<{
  country: string;
  timezones: string[];
  multi: boolean;
}> {
  const res = await request<components["schemas"]["CountryTimezonesResponse"]>(
    `/settings/countries/${encodeURIComponent(code)}/timezones`,
  );
  return {
    country: res.country,
    timezones: res.timezones,
    multi: res.multi,
  };
}

/** timezone 단독 변경 (국가 유지). */
export async function apiUpdateTimezone(
  timezone: string,
  opts: { displayName?: string | null } = {},
): Promise<User> {
  const res = await request<UserResponse>("/settings/timezone", {
    method: "PATCH",
    body: { timezone },
  });
  return toUser(res, opts);
}
