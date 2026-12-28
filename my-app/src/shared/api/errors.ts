/**
 * 백엔드 공통 에러 응답({ status:"error", code, details })을 표현하는 에러 객체.
 * 분기는 HTTP status 가 아니라 도메인 `code` 문자열로 한다. (api.yaml x-error-codes)
 */
import type { TranslationKey } from "@/shared/lib/i18n";

/**
 * 에러 details 항목. 대부분 `{field, message}` 지만 코드마다 모양이 다르다(api.yaml):
 *  - TODO_BATCH_FAILED            `[{ id, code }]`
 *  - AI_USAGE_LIMIT_EXCEEDED      `[{ scope: "day"|"month", used, limit }]`
 *  - AI_SUGGESTION_STALE          `[{ todoId }]`
 *  - AI_PROPOSAL_STALE            `[{ key, todoId, entryId? }]`
 *  - RETRO_SUMMARY_RATE_LIMIT_EXCEEDED `[{ summaryType, limit, windowSeconds, retryAfterSeconds }]`
 *  - AI_PROPOSAL_CONFIRM_REQUIRED `[{ sources, flagged }]`
 *  - TOPIC_LIMIT_REACHED          `[{ limit }]`
 * 코드별 모양은 아래 detailsOf* 헬퍼에서 한 번만 좁힌다.
 */
export interface ApiErrorDetail {
  field?: string;
  message?: string;
  [key: string]: unknown;
}

export class ApiError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly details: ApiErrorDetail[];

  constructor(code: string, httpStatus: number, details: ApiErrorDetail[] = []) {
    super(code);
    this.name = "ApiError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

/**
 * OAuth 팝업/연결 흐름의 error 값 → i18n 키.
 * error 는 콜백 postMessage 의 백엔드 코드(AUTH_OAUTH_* 등, auth v2 에서 세분화) 또는
 * FE 내부 값(popup-blocked 등)이다. 사용자가 팝업을 닫은 경우(popup-closed)는 null.
 * 알 수 없는 값(INTERNAL_ERROR, missing_params, provider 원문 에러 등)은 generic 으로 처리.
 */
export function oauthErrorMessageKey(error: string): TranslationKey | null {
  switch (error) {
    case "popup-closed":
      return null;
    case "popup-blocked":
      return "auth.oauth.error.popupBlocked";
    case "AUTH_OAUTH_CODE_INVALID":
      return "auth.oauth.error.codeInvalid";
    case "AUTH_OAUTH_STATE_INVALID":
      return "auth.oauth.error.stateInvalid";
    case "AUTH_OAUTH_EMAIL_NOT_VERIFIED":
      return "auth.oauth.error.emailNotVerified";
    case "AUTH_OAUTH_PROVIDER_UNAVAILABLE":
      return "auth.oauth.error.providerUnavailable";
    case "AUTH_OAUTH_PROVIDER_RESPONSE_INVALID":
      return "auth.oauth.error.providerResponseInvalid";
    case "AUTH_OAUTH_ACCOUNT_ALREADY_LINKED":
    case "account-already-linked":
      return "auth.oauth.error.accountAlreadyLinked";
    case "AUTH_OAUTH_PROVIDER_ALREADY_LINKED":
    case "provider-already-linked":
      return "auth.oauth.error.providerAlreadyLinked";
    case "CACHE_UNAVAILABLE":
      return "auth.oauth.error.unavailable";
    default:
      return "auth.oauth.error.generic";
  }
}

/**
 * GitHub/Google Calendar 연동 API(v2)의 세분화된 에러코드 → i18n 키.
 * 매핑이 없는 코드(구 v1 코드 GITHUB_API_UNAVAILABLE / GOOGLE_CALENDAR_API_UNAVAILABLE 등)는
 * null — 호출측이 기존 generic 안내로 처리한다(롤백 대비).
 */
export function integrationErrorMessageKey(
  code: string,
): TranslationKey | null {
  switch (code) {
    case "GITHUB_PERMISSION_DENIED":
      return "integration.error.githubPermissionDenied";
    case "GITHUB_RATE_LIMITED":
      return "integration.error.githubRateLimited";
    case "GITHUB_RESPONSE_INVALID":
      return "integration.error.githubResponseInvalid";
    case "GOOGLE_CALENDAR_RATE_LIMITED":
      return "integration.error.calendarRateLimited";
    case "GOOGLE_CALENDAR_RESPONSE_INVALID":
      return "integration.error.calendarResponseInvalid";
    default:
      return null;
  }
}

// ─── 백엔드 리디자인(2026-12-10) 에러 코드 → i18n 키 ───────────────────────────
const MAPPED_CODES = [
  "AUTH_REAUTH_REQUIRED",
  "AUTH_DELETE_CONFIRM_MISMATCH",
  "AVATAR_TOO_LARGE",
  "AVATAR_UNSUPPORTED_TYPE",
  "CALENDAR_NAME_DUPLICATE",
  "CALENDAR_LIMIT_EXCEEDED",
  "CALENDAR_DEFAULT_UNDELETABLE",
  "CALENDAR_NOT_FOUND",
  "TAG_NOT_FOUND",
  "TODO_BATCH_FAILED",
  "TODO_QUERY_CONFLICT",
  "TRASH_ITEM_NOT_FOUND",
  "TRASH_KIND_INVALID",
  "EXPORT_IN_PROGRESS",
  "EXPORT_DAILY_LIMIT",
  "EXPORT_EXPIRED",
  "EXPORT_NOT_FOUND",
  "STORAGE_UNAVAILABLE",
  "GITHUB_RANGE_TOO_LONG",
  "GITHUB_COMMIT_QUERY_INVALID",
  "SETTINGS_UI_PREFS_TOO_LARGE",
  "VALIDATION_ERROR",
  "AI_USAGE_LIMIT_EXCEEDED",
  "AI_LLM_UNAVAILABLE",
  "AI_CONVERSATION_NOT_FOUND",
  "AI_SUGGESTION_NOT_FOUND",
  "AI_SUGGESTION_ACTION_INVALID",
  "AI_SUGGESTION_STALE",
  "AI_PROPOSAL_NOT_FOUND",
  "AI_PROPOSAL_ALREADY_APPLIED",
  "AI_PROPOSAL_STALE",
  "AI_PROPOSAL_STATE_INVALID",
  "AI_PROPOSAL_ITEMS_INVALID",
  "AI_PROPOSAL_CONFIRM_REQUIRED",
  "AI_MEMORY_LIMIT_EXCEEDED",
  "AI_MEMORY_NOT_FOUND",
  "AI_SCHEDULE_LIMIT_EXCEEDED",
  "AI_SCHEDULE_NOT_FOUND",
  "JOURNAL_ENTRY_ALREADY_EXISTS",
  "JOURNAL_ENTRY_NOT_FOUND",
  "TODO_NOT_FOUND",
  "FOLDER_NOT_FOUND",
  "FOLDER_NAME_DUPLICATED",
  "GITHUB_CONNECTION_NOT_FOUND",
  "GITHUB_TOKEN_INVALID",
  "GITHUB_PUSH_TARGET_NOT_SET",
  "GITHUB_REPOSITORY_NOT_LINKED",
  "GITHUB_REPOSITORY_NOT_FOUND",
  "GITHUB_PUSH_FAILED",
  "GITHUB_API_UNAVAILABLE",
  "RETRO_SUMMARY_RATE_LIMIT_EXCEEDED",
  "CHAT_PROVIDER_UNAVAILABLE",
  "CHAT_NOT_CONNECTED",
  "CHAT_ACCOUNT_ALREADY_LINKED",
  "CHAT_OAUTH_FAILED",
  "CHAT_DELIVERY_BLOCKED",
  "CHAT_SEND_RATE_LIMITED",
  "TIMEOUT",
  "INTERNAL_ERROR",
] as const;
type MappedCode = (typeof MAPPED_CODES)[number];
const MAPPED = new Set<string>(MAPPED_CODES);

/** 에러 code → 안내 문구 i18n 키. 매핑이 없으면 null(호출측이 generic 안내). */
export function apiErrorMessageKey(code: string): TranslationKey | null {
  return MAPPED.has(code) ? (`error.${code as MappedCode}` as const) : null;
}

/** 안내 문구 interpolation 변수(예: AI_USAGE_LIMIT_EXCEEDED 의 used/limit). */
export function apiErrorMessageVars(e: ApiError): Record<string, string | number> | undefined {
  if (e.code === "AI_USAGE_LIMIT_EXCEEDED") {
    const d = usageLimitDetail(e);
    if (d) return { used: d.used, limit: d.limit };
    return { used: "?", limit: "?" };
  }
  return undefined;
}

/** TODO_BATCH_FAILED — 실패한 할 일 id 와 그 사유 코드. */
export function batchFailures(e: ApiError): Array<{ id: string; code: string }> {
  if (e.code !== "TODO_BATCH_FAILED") return [];
  return e.details.flatMap((d) =>
    typeof d["id"] === "string" ? [{ id: d["id"], code: String(d["code"] ?? "") }] : [],
  );
}

/** AI_USAGE_LIMIT_EXCEEDED — `details[0]` 의 `{scope, used, limit}`. */
export function usageLimitDetail(
  e: ApiError,
): { scope: string; used: number; limit: number } | null {
  if (e.code !== "AI_USAGE_LIMIT_EXCEEDED") return null;
  const d = e.details[0];
  if (!d || typeof d["used"] !== "number" || typeof d["limit"] !== "number") return null;
  return { scope: String(d["scope"] ?? ""), used: d["used"], limit: d["limit"] };
}

/** AI_PROPOSAL_CONFIRM_REQUIRED — `details[0]` 의 `{sources, flagged}`. */
export function confirmRequiredDetail(
  e: ApiError,
): { sources: string[]; flagged: number } | null {
  if (e.code !== "AI_PROPOSAL_CONFIRM_REQUIRED") return null;
  const d = e.details[0];
  if (!d) return { sources: [], flagged: 0 };
  return {
    sources: Array.isArray(d["sources"]) ? d["sources"].map(String) : [],
    flagged: typeof d["flagged"] === "number" ? d["flagged"] : 0,
  };
}

/** RETRO_SUMMARY_RATE_LIMIT_EXCEEDED — 다시 만들 수 있을 때까지 남은 초. 모르면 null. */
export function summaryRetryAfter(e: ApiError): number | null {
  if (e.code !== "RETRO_SUMMARY_RATE_LIMIT_EXCEEDED") return null;
  const s = e.details[0]?.["retryAfterSeconds"];
  return typeof s === "number" && s > 0 ? s : null;
}
