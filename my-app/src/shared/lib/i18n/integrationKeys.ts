/**
 * 백엔드 리디자인 연동(2026-12-10)으로 추가된 번역 키.
 *
 * ko·en 은 모두 채워야 한다(locales/integration/{ko,en}.ts — 누락 시 컴파일 에러).
 * 나머지 14개 로케일은 아직 번역 전이라 dictionaries.ts 에서 영어 값으로 채운다
 * (번역이 생기면 locales/integration/<locale>.ts 를 추가해 덮어쓴다).
 */
export type IntegrationKey =
  // ─── 공통 ───
  | "common.retry"
  | "common.empty"
  | "common.undo"
  // ─── 에러 코드 → 안내 문구 ───
  | "error.AUTH_REAUTH_REQUIRED"
  | "error.AUTH_DELETE_CONFIRM_MISMATCH"
  | "error.AVATAR_TOO_LARGE"
  | "error.AVATAR_UNSUPPORTED_TYPE"
  | "error.CALENDAR_NAME_DUPLICATE"
  | "error.CALENDAR_LIMIT_EXCEEDED"
  | "error.CALENDAR_DEFAULT_UNDELETABLE"
  | "error.CALENDAR_NOT_FOUND"
  | "error.TAG_NOT_FOUND"
  | "error.TODO_BATCH_FAILED"
  | "error.TODO_QUERY_CONFLICT"
  | "error.TRASH_ITEM_NOT_FOUND"
  | "error.TRASH_KIND_INVALID"
  | "error.EXPORT_IN_PROGRESS"
  | "error.EXPORT_DAILY_LIMIT"
  | "error.EXPORT_EXPIRED"
  | "error.EXPORT_NOT_FOUND"
  | "error.STORAGE_UNAVAILABLE"
  | "error.GITHUB_RANGE_TOO_LONG"
  | "error.GITHUB_COMMIT_QUERY_INVALID"
  | "error.SETTINGS_UI_PREFS_TOO_LARGE"
  | "error.VALIDATION_ERROR"
  | "error.AI_USAGE_LIMIT_EXCEEDED"
  | "error.AI_LLM_UNAVAILABLE"
  | "error.AI_CONVERSATION_NOT_FOUND"
  | "error.AI_SUGGESTION_NOT_FOUND"
  | "error.AI_SUGGESTION_ACTION_INVALID"
  | "error.AI_SUGGESTION_STALE"
  | "error.AI_PROPOSAL_NOT_FOUND"
  | "error.AI_PROPOSAL_ALREADY_APPLIED"
  | "error.AI_PROPOSAL_STALE"
  | "error.AI_PROPOSAL_STATE_INVALID"
  | "error.AI_PROPOSAL_ITEMS_INVALID"
  | "error.AI_PROPOSAL_CONFIRM_REQUIRED"
  | "error.AI_MEMORY_LIMIT_EXCEEDED"
  | "error.AI_MEMORY_NOT_FOUND"
  | "error.AI_SCHEDULE_LIMIT_EXCEEDED"
  | "error.AI_SCHEDULE_NOT_FOUND"
  | "error.JOURNAL_ENTRY_ALREADY_EXISTS"
  | "error.TIMEOUT"
  | "error.INTERNAL_ERROR";
