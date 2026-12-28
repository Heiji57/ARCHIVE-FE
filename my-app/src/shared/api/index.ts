export { USE_API, API_BASE_URL } from "./config";
export {
  ApiError,
  isApiError,
  oauthErrorMessageKey,
  integrationErrorMessageKey,
  apiErrorMessageKey,
  apiErrorMessageVars,
  batchFailures,
  usageLimitDetail,
  confirmRequiredDetail,
  summaryRetryAfter,
} from "./errors";
export {
  request,
  refreshAccessToken,
  setSessionInvalidatedHandler,
} from "./client";
export { getAccessToken, getSessionEpoch, setAccessToken } from "./tokenStore";
export {
  apiRequestEmailCode,
  apiVerifyEmailCode,
  apiCompleteSignup,
  apiCompleteOnboarding,
  apiLogin,
  apiLogout,
  apiUpdateProfile,
  apiUploadAvatar,
  apiDeleteAvatar,
  apiDeleteAccount,
  AVATAR_TYPES,
  AVATAR_MAX_BYTES,
  apiRestoreSession,
  apiOAuthLogin,
  apiLinkOAuth,
  apiRequestPasswordReset,
  apiConfirmPasswordReset,
} from "./auth";
export {
  apiListTodos,
  apiGetTodoStats,
  apiCreateTodo,
  apiUpdateTodo,
  apiDeleteTodo,
  apiLinkCalendarTodo,
  apiUnlinkCalendarTodo,
  apiSearchTags,
  apiListTags,
  apiUpdateTag,
  apiDeleteTag,
  apiReorderTags,
  apiBatchUpdateTodos,
  apiQueryTodos,
  revertPatchFrom,
  type TodoBatchOperation,
  type TodoBatchResult,
} from "./todos";
export {
  apiListUserCalendars,
  apiCreateUserCalendar,
  apiUpdateUserCalendar,
  apiDeleteUserCalendar,
} from "./userCalendars";
export {
  apiGetCalendarConnection,
  apiConnectCalendar,
  apiDisconnectCalendar,
  type CalendarConnection,
} from "./calendar";
export {
  apiListEntries,
  apiListEntriesPaginated,
  apiCreateEntry,
  apiGetEntry,
  apiUpsertEntry,
  apiDeleteEntry,
} from "./entries";
export type { EntryPage } from "./entries";
export {
  apiCreateFolder,
  apiListFolders,
  apiGetFolderContents,
  apiUpdateFolder,
  apiDeleteFolder,
  apiMoveEntryToFolder,
} from "./folders";
export type { FolderContents } from "./folders";
export {
  apiGetSettings,
  apiPatchSettings,
  apiSetPushTarget,
  apiUnsubscribeEmailDigest,
  apiGetCountryTimezones,
  apiUpdateCountry,
  apiUpdateTimezone,
} from "./settings";
export {
  apiGenerateSummary,
  apiGetSummary,
  apiGetSummaryEntry,
  apiGetSummaryReadiness,
  apiUpdateSummaryContent,
  apiListSummaries,
  apiListSummaryTemplates,
  apiCreateSummaryTemplate,
  apiUpdateSummaryTemplate,
  apiDeleteSummaryTemplate,
  apiSetActiveSummaryTemplate,
  streamSummary,
  toSummaryEntry,
  type MappedSummary,
  type SummaryStreamHandlers,
  type SummaryTemplate,
} from "./summaries";
export {
  apiListNotifications,
  apiMarkNotificationRead,
  apiMarkAllNotificationsRead,
  apiDeleteNotification,
  apiClearNotifications,
  streamNotifications,
  type CalendarSyncSSEEvent,
} from "./notifications";
export {
  apiListSessions,
  apiRevokeSession,
  apiRevokeOtherSessions,
} from "./sessions";
export {
  apiListTemplates,
  apiCreateTemplate,
  apiUpdateTemplate,
  apiDeleteTemplate,
  apiResetTemplate,
  apiSetActiveTemplate,
} from "./templates";
export {
  apiGlobalSearch,
  type GlobalSearchResult,
  type TopicSearchHit,
  type SearchScope,
} from "./search";
export {
  apiGetConnection,
  apiListAvailableRepos,
  apiListLinkedRepos,
  apiLinkRepo,
  apiUpdateRepo,
  apiUnlinkAllRepos,
  apiUnlinkRepo,
  apiSyncAllRepos,
  apiGetCommits,
  apiPushRetrospective,
  type PushRetrospectivePayload,
  type PushRetrospectiveResult,
} from "./github";
export {
  apiListTopics,
  apiCreateTopic,
  apiUpdateTopic,
  apiDeleteTopic,
  apiGenerateDigest,
  apiGetDigest,
  apiGetTopicStats,
  apiGetTopicSources,
  streamTopicDigest,
  getTopicLimitFromError,
  type TopicDigestStreamHandlers,
} from "./topics";
export {
  apiListTrash,
  apiRestoreTrashItem,
  apiPurgeTrashItem,
  apiEmptyTrash,
  type TrashItem,
  type TrashKind,
  type TrashPage,
} from "./trash";
export {
  apiStartExport,
  apiGetExport,
  resolveDownloadUrl,
  type ExportJob,
  type ExportScope,
  type ExportFormat,
  type ExportStatus,
} from "./exports";
export {
  apiListChatConnections,
  apiConnectChat,
  apiUpdateChat,
  apiSendChatNow,
  apiDisconnectChat,
  type ChatConnection,
  type ChatPatch,
  type ChatProvider,
} from "./chat";
export * from "./ai";
