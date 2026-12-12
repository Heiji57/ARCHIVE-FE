/**
 * API(snake_case) ↔ FE 도메인(camelCase) 변환 경계.
 * 이 파일에서만 변환하고 FE 내부는 기존 camelCase 타입을 그대로 쓴다.
 */
import type { GithubPush, JournalEntry } from "@/entities/entry/model/types";
import { formatSummaryTitle } from "@/entities/entry/lib/summaryTitle";
import type { Folder } from "@/entities/folder/model/types";
import type {
  NoticeCategory,
  NoticeType,
  NotificationItem,
} from "@/entities/notification/model/types";
import type { RetroTemplate } from "@/entities/template/model/types";
import type { RecurrenceRule, Todo, TodoStats, Weekday } from "@/entities/todo/model/types";
import type { OAuthProvider, User } from "@/entities/user/model/types";
import { DEFAULT_SETTINGS, type AppSettings, type WorkSchedule } from "@/app/model/settings";
import { readSpellCheckPref } from "@/shared/lib/spellCheckPrefs";
import { readTodoBoardRange } from "@/shared/lib/todoRangePrefs";
import { utcISOToLocalTime } from "@/shared/lib/date";
import { toSupportedLocale } from "@/shared/lib/i18n";
import type { components } from "./schema";

type UserResponse = components["schemas"]["UserResponse"];
type TodoResponse = components["schemas"]["TodoResponse"];
type TodoStatsResponse = components["schemas"]["TodoStatsResponse"];
type EntryResponse = components["schemas"]["EntryResponse"];
type FolderResponse = components["schemas"]["FolderResponse"];
type SettingsResponse = components["schemas"]["SettingsResponse"];
type NotificationResponse = components["schemas"]["NotificationResponse"];
type RetroTemplateResponse = components["schemas"]["RetroTemplateResponse"];
type RecurrenceRuleApi = components["schemas"]["RecurrenceRule"];

/**
 * API UserResponse 를 FE User 로 변환.
 * displayName·avatarUrl 은 서버 값을 쓴다(없으면 displayName 은 opts → email local-part 순으로 폴백).
 * oauthProvider·createdAt 은 API 미제공 — 클라 전용 보존/폴백.
 * avatarUrl 은 운영에선 CDN 절대 주소, 개발에선 `/static/avatars/…` 상대 경로 — 그대로 <img src> 에 쓴다.
 */
export function toUser(
  api: UserResponse,
  opts: { displayName?: string | null; oauthProvider?: OAuthProvider | null } = {},
): User {
  const fallbackName = api.email.split("@")[0] ?? api.email;
  return {
    id: api.id,
    email: api.email,
    // 서버 제공 필드 (country/timezone 필수, region nullable)
    country: api.country,
    region: api.region ?? null,
    timezone: api.timezone,
    displayName: api.displayName?.trim() || opts.displayName?.trim() || fallbackName,
    hasServerDisplayName: Boolean(api.displayName?.trim()),
    avatarUrl: api.avatarUrl ?? null,
    // 아래는 API 미제공 — 클라 전용 보존/폴백
    oauthProvider: opts.oauthProvider ?? null,
    createdAt: new Date().toISOString(),
  };
}

// ─── Todo ─────────────────────────────────────────────────────────────────
export function toTodo(api: TodoResponse): Todo {
  // 서버는 시간을 UTC ISO + timezone 으로 보관 → FE 표시는 "HH:mm" 벽시계로 환산.
  const startTime = api.start_time
    ? utcISOToLocalTime(api.start_time, api.timezone ?? undefined)
    : null;
  const endTime = api.end_time
    ? utcISOToLocalTime(api.end_time, api.timezone ?? undefined)
    : null;
  return {
    id: api.id,
    title: api.title,
    status: api.status,
    completed: api.completed,
    dateKey: api.date_key,
    description: api.description,
    createdAt: api.created_at,
    completedAt: api.completed_at ?? null,
    startTime,
    endTime,
    calendarLinked: api.calendar_linked,
    calendarPushStatus: api.calendar_push_status ?? null,
    isVirtual: api.is_virtual ?? false,
    seriesId: api.series_id ?? null,
    originalDateKey: api.original_date_key ?? null,
    recurrenceRule: api.recurrence_rule ? toRecurrenceRule(api.recurrence_rule) : null,
    seriesRule: api.series_rule ? toRecurrenceRule(api.series_rule) : null,
    tags: api.tags ?? [],
    dueDate: api.due_date_key ?? null,
    calendarId: api.calendar_id ?? null,
  };
}

/** RecurrenceRule(snake) → FE RecurrenceRule(camel). */
export function toRecurrenceRule(api: RecurrenceRuleApi): RecurrenceRule {
  return {
    unit: api.unit,
    interval: api.interval,
    until: api.until ?? null,
    // api.yaml 이 0~6 범위를 보장한다 — 리터럴 유니온으로 좁히기만 한다.
    weekdays: (api.weekdays as Weekday[] | null | undefined) ?? null,
    monthWeek: api.month_week ?? null,
  };
}

/** FE RecurrenceRule(camel) → 요청 RecurrenceRule(snake). 단위 전용 필드는 해당 단위일 때만 보낸다. */
export function fromRecurrenceRule(rule: RecurrenceRule): RecurrenceRuleApi {
  return {
    unit: rule.unit,
    interval: rule.interval,
    until: rule.until,
    ...(rule.unit === "week" && rule.weekdays ? { weekdays: rule.weekdays } : {}),
    ...(rule.unit === "month" ? { month_week: rule.monthWeek ?? null } : {}),
  };
}

/** TodoStatsResponse(snake) → TodoStats(camel). GET /todos/stats */
export function toTodoStats(api: TodoStatsResponse): TodoStats {
  return {
    range: api.range,
    total: api.total,
    doneCount: api.done_count,
    inProgressCount: api.in_progress_count,
    notStartCount: api.not_start_count,
    completionRate: api.completion_rate,
    weeklyTrend: api.weekly_trend.map((d) => ({
      dateKey: d.date_key,
      doneCount: d.done_count,
    })),
    tagDistribution: api.tag_distribution.map((t) => ({
      tag: t.tag,
      count: t.count,
    })),
    retroCount: api.retro_count,
  };
}

// ─── JournalEntry ───────────────────────────────────────────────────────────
export function toEntry(api: EntryResponse): JournalEntry {
  // api.githubPush 는 camelCase 그대로 (api.yaml 정의). null = 미push.
  const githubPush: GithubPush | null = api.githubPush
    ? {
        pushedAt: api.githubPush.pushedAt,
        commitSha: api.githubPush.commitSha,
        htmlUrl: api.githubPush.htmlUrl,
        path: api.githubPush.path,
        repositoryFullName: api.githubPush.repositoryFullName,
      }
    : null;
  const isSummary = api.isSummary ?? false;
  return {
    id: api.id,
    dateKey: api.date_key,
    // 요약(GET /entries/paginated, isSummary=true)은 서버 title 기본값
    // ("{periodStart} ~ {periodEnd}") 대신 FE 자체 라벨을 쓴다 — toSummaryEntry
    // (GET /summaries)와 동일한 항목이 같은 제목으로 보이도록 포맷을 공유한다.
    title: isSummary ? formatSummaryTitle(api.retro_type, api.date_key) : api.title,
    content: api.content,
    retroType: api.retro_type,
    updatedAt: api.updated_at ?? api.created_at,
    githubPush,
    // synced 는 서버 push 레코드 기반 (localStorage 서명 불필요)
    synced: githubPush !== null,
    isSummary,
    status: api.status ?? null,
    folderId: api.folderId ?? null,
  };
}

// ─── Folder ─────────────────────────────────────────────────────────────────
export function toFolder(api: FolderResponse): Folder {
  return {
    id: api.id,
    name: api.name,
    parentFolderId: api.parentFolderId ?? null,
    folderCount: api.folderCount,
    entryCount: api.entryCount,
    createdAt: api.createdAt,
    updatedAt: api.updatedAt ?? null,
  };
}

// ─── Settings ────────────────────────────────────────────────────────────────
const NOTIFICATION_PREF_KEYS = ["due", "summary", "schedule", "sync", "ai"] as const;

export function toSettings(api: SettingsResponse, current?: AppSettings): AppSettings {
  const prefs = { ...DEFAULT_SETTINGS.notificationPrefs };
  for (const k of NOTIFICATION_PREF_KEYS) {
    const v = api.notificationPrefs?.[k];
    if (typeof v === "boolean") prefs[k] = v;
  }
  return {
    // 서버는 BCP-47 문자열을 그대로 저장하므로 지원하지 않는 값은 영어로 맞춘다.
    locale: toSupportedLocale(api.locale) ?? "en",
    autoSummary: {
      weekly: api.autoSummaryWeekly,
      monthly: api.autoSummaryMonthly,
      yearly: api.autoSummaryYearly,
    },
    notificationRetentionDays: api.notificationRetentionDays,
    calendarAutoPushTodo: api.calendarAutoPushTodo ?? false,
    calendarAutoDeleteTodo: api.calendarAutoDeleteTodo ?? false,
    weekStart: api.weekStart ?? DEFAULT_SETTINGS.weekStart,
    workSchedule: toWorkSchedule(api.workSchedule),
    defaultTodoMinutes: api.defaultTodoMinutes ?? DEFAULT_SETTINGS.defaultTodoMinutes,
    dayEndReminder: {
      enabled: api.dayEndReminder?.enabled ?? DEFAULT_SETTINGS.dayEndReminder.enabled,
      at: api.dayEndReminder?.at ?? DEFAULT_SETTINGS.dayEndReminder.at,
    },
    notificationPrefs: prefs,
    quietHours: {
      enabled: api.quietHours?.enabled ?? DEFAULT_SETTINGS.quietHours.enabled,
      from: api.quietHours?.from ?? DEFAULT_SETTINGS.quietHours.from,
      to: api.quietHours?.to ?? DEFAULT_SETTINGS.quietHours.to,
    },
    emailDigest: api.emailDigest ?? DEFAULT_SETTINGS.emailDigest,
    uiPreferences: api.uiPreferences ?? {},
    // FE-only fields — preserve existing local values (not stored server-side)
    lastScheduleCheckAt: current?.lastScheduleCheckAt ?? null,
    todoBoardRange:
      current?.todoBoardRange ??
      readTodoBoardRange(DEFAULT_SETTINGS.todoBoardRange),
    spellCheck:
      current?.spellCheck ?? readSpellCheckPref(DEFAULT_SETTINGS.spellCheck),
  };
}

/** SettingsResponse.workSchedule(자유 object) → WorkSchedule. 형식이 어긋나면 기본값. */
function toWorkSchedule(raw: unknown): WorkSchedule {
  if (!raw || typeof raw !== "object") return DEFAULT_SETTINGS.workSchedule;
  const obj = raw as { days?: unknown; perDay?: unknown };
  const days = Array.isArray(obj.days)
    ? obj.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6)
    : DEFAULT_SETTINGS.workSchedule.days;
  const perDay =
    obj.perDay && typeof obj.perDay === "object"
      ? (obj.perDay as WorkSchedule["perDay"])
      : undefined;
  return perDay ? { days, perDay } : { days };
}

// ─── Notification ────────────────────────────────────────────────────────────
// API type 'error' 는 FE 에 없으므로 'warning' 으로, category 는 그대로 매핑.
const NOTICE_TYPE_MAP: Record<NotificationResponse["type"], NoticeType> = {
  info: "info",
  success: "success",
  warning: "warning",
  error: "warning",
};

export function toNotification(api: NotificationResponse): NotificationItem {
  return {
    id: api.id,
    type: NOTICE_TYPE_MAP[api.type],
    category: api.category as NoticeCategory,
    link: api.link?.kind ? { kind: api.link.kind, ...(api.link.id ? { id: api.link.id } : {}) } : null,
    title: api.title,
    message: api.message,
    timestamp: api.created_at,
    read: api.is_read,
  };
}

export function toTemplate(api: RetroTemplateResponse): RetroTemplate {
  return {
    id: api.id,
    name: api.name,
    retroType: api.retro_type,
    content: api.content,
    isDefault: api.is_default,
    isActive: api.is_active,
    createdAt: api.created_at,
    updatedAt: api.updated_at ?? api.created_at,
  };
}
