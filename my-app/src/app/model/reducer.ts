import type { AppAction } from "@/app/model/actions";
import { DEFAULT_SETTINGS } from "@/app/model/settings";
import type { AppState } from "@/app/model/types";
import type { JournalEntry } from "@/entities/entry/model/types";
import { INITIAL_GITHUB_STATE } from "@/entities/github/model/types";
import type { NotificationItem } from "@/entities/notification/model/types";
import {
  defaultTemplateContent,
  defaultTemplateId,
  localizeDefaultTemplates,
} from "@/entities/template";
import { isInSeries } from "@/entities/todo/lib/selectors";
import type { Todo } from "@/entities/todo/model/types";
import { createId } from "@/shared/lib/id";
import { readTodoBoardRange } from "@/shared/lib/todoRangePrefs";

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "todo/add":
      return {
        ...state,
        todos: [
          ...state.todos,
          createTodo(
            action.payload.title,
            action.payload.dateKey,
            action.payload.status,
            action.payload.description,
            action.payload.id,
            action.payload.startTime,
            action.payload.endTime,
            action.payload.recurrenceRule,
            action.payload.tags,
            action.payload.dueDate,
          ),
        ],
      };

    case "todo/update":
      return {
        ...state,
        todos: state.todos.map((todo) =>
          todo.id === action.payload.id
            ? applyTodoPatch(todo, action.payload.patch)
            : todo,
        ),
      };

    case "todo/move":
      return {
        ...state,
        todos: state.todos.map((todo) =>
          todo.id === action.payload.id
            ? { ...todo, dateKey: action.payload.dateKey }
            : todo,
        ),
      };

    case "todo/upsert": {
      const idx = state.todos.findIndex((t) => t.id === action.payload.todo.id);
      if (idx >= 0) {
        const next = state.todos.slice();
        next[idx] = action.payload.todo;
        return { ...state, todos: next };
      }
      return { ...state, todos: [...state.todos, action.payload.todo] };
    }

    case "todo/remove":
      return {
        ...state,
        todos: state.todos.filter((t) => t.id !== action.payload.id),
      };

    case "todo/removeSeries": {
      const { seriesId, fromDateKey } = action.payload;
      return {
        ...state,
        todos: state.todos.filter(
          (t) =>
            !(
              t.seriesId === seriesId &&
              (fromDateKey === null || t.dateKey >= fromDateKey)
            ),
        ),
      };
    }

    case "todo/set-calendar": {
      const { id, calendarLinked, calendarPushStatus } = action.payload;
      return {
        ...state,
        todos: state.todos.map((t) =>
          t.id === id ? { ...t, calendarLinked, calendarPushStatus } : t,
        ),
      };
    }

    case "hydrate/todos": {
      // 서버 응답에 같은 id 의 row 가 두 번 포함될 수 있다(반복 시리즈의 예외 row 실체화
      // 시점과 가상 인스턴스 확장 로직이 겹치는 경우 관찰됨 — 백엔드 확인 필요). id 기준으로
      // 중복 제거해 화면에 같은 할 일이 두 장으로 보이고 하나만 수정해도 둘 다 바뀌는
      // 현상(같은 id 라 리듀서가 둘 다 매칭)을 막는다. 마지막 항목을 우선한다.
      const deduped = dedupeTodosById(action.payload.todos);
      // dueDate 는 서버가 반환하지만, 일간 뷰처럼 좁은 범위 조회 시 이전에 로드된
      // 스패닝 할 일이 응답에 포함되지 않을 수 있으므로 기존 값을 보존용 폴백으로 유지.
      const prevDueMap = new Map(
        state.todos.filter((t) => t.dueDate != null).map((t) => [t.id, t.dueDate!]),
      );
      const enriched =
        prevDueMap.size === 0
          ? deduped
          : deduped.map((t) =>
              prevDueMap.has(t.id) ? { ...t, dueDate: prevDueMap.get(t.id) } : t,
            );
      return { ...state, todos: enriched };
    }

    case "hydrate/entries":
      // 일간 회고만 온다. 로그인 직후 목록·리캡이 먼저 받아 둔 요약은 지우지 않는다.
      return { ...state, entries: [...action.payload.entries, ...state.entries.filter((e) => e.isSummary && !action.payload.entries.some((x) => x.id === e.id))] };

    case "entries/replaceDates": {
      // 몇 날짜·종류의 회고만 서버 값으로 맞춘다. 응답에 없는 로컬 회고(휴지통으로 간 것)는 뺀다.
      const keys = new Set(action.payload.targets.map((x) => `${x.retroType}|${x.dateKey}`));
      const keep = new Set(action.payload.keepIds ?? []);
      const freshIds = new Set(action.payload.entries.map((e) => e.id));
      const kept = state.entries.filter(
        (e) => e.isSummary || keep.has(e.id) || freshIds.has(e.id) || !keys.has(`${e.retroType}|${e.dateKey}`),
      );
      return { ...state, entries: mergeEntries(kept, action.payload.entries, keep) };
    }

    case "entries/remove": {
      const ids = new Set(action.payload.ids);
      return { ...state, entries: state.entries.filter((e) => !ids.has(e.id)) };
    }

    case "entries/merge":
      return {
        ...state,
        entries: mergeEntries(state.entries, action.payload.entries, new Set(action.payload.keepIds ?? [])),
      };

    case "folder/merge": {
      const byId = new Map(state.folders.map((f) => [f.id, f]));
      for (const folder of action.payload.folders) {
        byId.set(folder.id, folder);
      }
      return { ...state, folders: [...byId.values()] };
    }

    case "folder/remove": {
      const { id, entriesToTrash = true } = action.payload;
      return {
        ...state,
        folders: state.folders
          .filter((f) => f.id !== id)
          .map((f) => (f.parentFolderId === id ? { ...f, parentFolderId: null } : f)),
        // 서버: 폴더 바로 안의 회고는 휴지통으로 간다(하위 폴더만 최상위로 해제).
        // mock·데모: 휴지통이 없으니 예전처럼 미분류로 옮긴다.
        entries: entriesToTrash
          ? state.entries.filter((e) => e.folderId !== id)
          : state.entries.map((e) => (e.folderId === id ? { ...e, folderId: null } : e)),
      };
    }

    case "hydrate/notifications":
      return { ...state, notifications: action.payload.notifications };

    case "hydrate/settings":
      // SettingsResponse 에 없는 FE 전용 필드(lastScheduleCheckAt)는 기존 값을 보존한다.
      return {
        ...state,
        settings: {
          ...action.payload.settings,
          lastScheduleCheckAt: state.settings.lastScheduleCheckAt,
        },
        templates: localizeDefaultTemplates(state.templates, action.payload.settings.locale),
      };

    case "settings/patch":
      return {
        ...state,
        settings: { ...state.settings, ...action.payload.patch },
      };

    case "hydrate/templates":
      return {
        ...state,
        templates: action.payload.templates,
        activeTemplateIds: {
          ...state.activeTemplateIds,
          ...action.payload.activeTemplateIds,
        },
      };

    case "entry/update":
      return {
        ...state,
        entries: state.entries.map((entry) =>
          entry.id === action.payload.id
            ? {
                ...entry,
                ...action.payload.patch,
                updatedAt: new Date().toISOString(),
              }
            : entry,
        ),
      };

    case "entry/upsert": {
      const existingIndex = state.entries.findIndex(
        (e) => e.id === action.payload.entry.id,
      );
      if (existingIndex >= 0) {
        const prev = state.entries[existingIndex];
        const next = state.entries.slice();
        next[existingIndex] = {
          ...prev,
          ...action.payload.entry,
          // SummaryResponse(GET /summaries/{id})엔 folderId 가 없어 toSummaryEntry
          // 가 항상 null 을 채운다 — 요약 재생성/되돌리기로 이 액션이 다시 실행돼도
          // 폴더 소속을 잃지 않도록 기존 값을 유지한다. 실제 폴더 이동은 항상
          // entry/update(folderId 패치)로만 이뤄진다.
          folderId: prev.folderId,
          updatedAt: new Date().toISOString(),
        };
        return { ...state, entries: next };
      }
      return {
        ...state,
        entries: [...state.entries, action.payload.entry],
      };
    }

    // POST/PUT 응답의 서버 entry 로 낙관적 로컬 entry 를 교체한다.
    // localId 항목과 serverEntry.id 를 이미 가진 항목(예: 하이드레이션된 동일
    // entry)을 모두 제거한 뒤 serverEntry 하나만 남긴다 → 어떤 경로(요약 덮어쓰기
    // 등)에서도 동일 entry 가 중복 생성되지 않게 한다.
    case "entry/replaceId": {
      const { localId, serverEntry } = action.payload;
      const rest = state.entries.filter(
        (e) => e.id !== localId && e.id !== serverEntry.id,
      );
      return { ...state, entries: [...rest, serverEntry] };
    }

    case "todo/replaceId": {
      const { localId, serverTodo } = action.payload;
      // entry/replaceId 와 동일하게 중복(localId + serverTodo.id) 제거 후 단일 유지.
      const rest = state.todos.filter(
        (t) => t.id !== localId && t.id !== serverTodo.id,
      );
      // 서버가 due_date_key 를 주므로 서버 값을 그대로 쓴다(예전처럼 로컬 dueDate 로 덮지 않는다 —
      // 마감일을 지운 PATCH 응답이 로컬 값으로 되살아나던 문제).
      return {
        ...state,
        todos: [...rest, serverTodo],
        lastTodoIdReplacement: { localId, newId: serverTodo.id },
      };
    }

    case "todo/replaceSeries": {
      const { localId, seriesIds, todos } = action.payload;
      const keep = new Set(action.payload.keepIds ?? []);
      const kept = state.todos.filter(
        (t) => keep.has(t.id) || (t.id !== localId && !seriesIds.some((id) => isInSeries(t, id))),
      );
      return {
        ...state,
        todos: [...kept, ...todos.filter((t) => !keep.has(t.id))],
      };
    }

    case "todo/upsertMany": {
      // 서버 응답(묶음 수정·되돌리기)을 그대로 반영 — 있으면 교체, 없으면 추가.
      const byId = new Map(action.payload.todos.map((t) => [t.id, t]));
      const kept = state.todos.map((t) => byId.get(t.id) ?? t);
      const existing = new Set(state.todos.map((t) => t.id));
      const added = action.payload.todos.filter((t) => !existing.has(t.id));
      return { ...state, todos: [...kept, ...added] };
    }

    case "todo/renameTag": {
      const { from, to } = action.payload;
      return {
        ...state,
        todos: state.todos.map((t) => {
          if (!t.tags.includes(from)) return t;
          const next = t.tags.flatMap((x) => (x === from ? (to ? [to] : []) : [x]));
          return { ...t, tags: [...new Set(next)] }; // 이미 있던 태그로 바꾸면 중복 제거
        }),
      };
    }

    case "todo/replaceDates": {
      // 몇 날짜만 서버 값으로 다시 맞춘다 — 그 날짜의 로컬 항목은 지우고(옮겨지거나 지워진 것 포함) 응답으로 채운다.
      const keys = new Set(action.payload.dateKeys);
      // 저장 대기 중(todoQueue)인 할 일은 로컬 값이 더 새롭다 — 서버 응답으로 덮지 않는다.
      const keep = new Set(action.payload.keepIds ?? []);
      const fresh = dedupeTodosById(action.payload.todos).filter((t) => !keep.has(t.id));
      const freshIds = new Set(fresh.map((t) => t.id));
      const kept = state.todos.filter(
        (t) => keep.has(t.id) || (!keys.has(t.dateKey) && !freshIds.has(t.id)),
      );
      return { ...state, todos: [...kept, ...fresh] };
    }

    case "todo/clearIdReplacement":
      return { ...state, lastTodoIdReplacement: null };

    case "github/setStatus":
      return {
        ...state,
        github: { ...state.github, status: action.payload.status },
      };

    case "github/setLinked":
      return {
        ...state,
        github: {
          ...state.github,
          status: action.payload.status,
          linkedRepositories: action.payload.repositories,
          ...(action.payload.login !== undefined
            ? { login: action.payload.login }
            : {}),
          ...(action.payload.pushTargetRepositoryId !== undefined
            ? { pushTargetRepositoryId: action.payload.pushTargetRepositoryId }
            : {}),
          ...(action.payload.hasVerifiedEmails !== undefined
            ? { hasVerifiedEmails: action.payload.hasVerifiedEmails }
            : {}),
        },
      };

    case "github/updateLinked":
      return {
        ...state,
        github: {
          ...state.github,
          linkedRepositories: state.github.linkedRepositories.map((r) =>
            r.id === action.payload.repositoryId
              ? { ...r, commitReadEnabled: action.payload.commitReadEnabled }
              : r,
          ),
        },
      };

    case "github/setPushTarget":
      return {
        ...state,
        github: {
          ...state.github,
          pushTargetRepositoryId: action.payload.repositoryId,
        },
      };

    case "github/setCommits":
      return {
        ...state,
        github: { ...state.github, commits: action.payload.commits },
      };

    case "calendar/setConnection":
      return {
        ...state,
        calendar: {
          ...state.calendar,
          status: action.payload.status,
          ...(action.payload.googleUserId !== undefined
            ? { googleUserId: action.payload.googleUserId }
            : {}),
          ...(action.payload.lastSyncedAt !== undefined
            ? { lastSyncedAt: action.payload.lastSyncedAt }
            : {}),
          // 미연결/재인증 상태로 바뀌면 캐시된 이벤트를 비운다.
          ...(action.payload.status === "not-connected"
            ? { events: [] }
            : {}),
        },
      };

    case "notification/push":
      // 동일 id 는 무시 (하이드레이션 ↔ SSE 실시간 수신 중복 방지)
      if (
        state.notifications.some((n) => n.id === action.payload.notification.id)
      ) {
        return state;
      }
      return {
        ...state,
        notifications: [action.payload.notification, ...state.notifications],
      };

    case "notification/dismiss":
    case "notification/clear":
      return {
        ...state,
        notifications: state.notifications.filter(
          (n) => n.id !== action.payload.id,
        ),
      };

    case "notification/markRead":
      return {
        ...state,
        notifications: state.notifications.map((n) =>
          n.id === action.payload.id ? { ...n, read: true } : n,
        ),
      };

    case "notification/markAllRead":
      return {
        ...state,
        notifications: state.notifications.map((n) =>
          n.read ? n : { ...n, read: true },
        ),
      };

    case "notification/clearRead":
      return {
        ...state,
        notifications: state.notifications.filter((n) => !n.read),
      };

    case "notification/clearAll":
      return { ...state, notifications: [] };

    case "notification/cleanup": {
      const cutoff =
        Date.now() - action.payload.retentionDays * 24 * 60 * 60 * 1000;
      return {
        ...state,
        notifications: state.notifications.filter(
          (n) => new Date(n.timestamp).getTime() >= cutoff,
        ),
      };
    }

    case "settings/locale":
      return {
        ...state,
        settings: { ...state.settings, locale: action.payload.locale },
        templates: localizeDefaultTemplates(state.templates, action.payload.locale),
      };

    case "settings/autoSummary":
      return {
        ...state,
        settings: {
          ...state.settings,
          autoSummary: {
            ...state.settings.autoSummary,
            ...action.payload.patch,
          },
        },
      };

    case "settings/retention":
      return {
        ...state,
        settings: {
          ...state.settings,
          notificationRetentionDays: action.payload.days,
        },
      };

    case "settings/todoBoardRange":
      return {
        ...state,
        settings: {
          ...state.settings,
          todoBoardRange: action.payload.range,
        },
      };

    case "settings/spellCheck":
      return {
        ...state,
        settings: {
          ...state.settings,
          spellCheck: action.payload.value,
        },
      };

    case "settings/calendarAutoPushTodo":
      return {
        ...state,
        settings: {
          ...state.settings,
          calendarAutoPushTodo: action.payload.value,
        },
      };

    case "settings/calendarAutoDeleteTodo":
      return {
        ...state,
        settings: {
          ...state.settings,
          calendarAutoDeleteTodo: action.payload.value,
        },
      };

    case "settings/scheduleCheck":
      return {
        ...state,
        settings: {
          ...state.settings,
          lastScheduleCheckAt: action.payload.timestamp,
        },
      };

    case "summary/start": {
      const now = new Date();
      return {
        ...state,
        pendingSummary: {
          id: createId("summary"),
          kind: action.payload.kind,
          startedAt: now.toISOString(),
          willCompleteAt: new Date(now.getTime() + 6000).toISOString(),
          minimized: false,
          targetDateKey: action.payload.targetDateKey,
        },
      };
    }

    case "summary/minimize":
      if (!state.pendingSummary) return state;
      return {
        ...state,
        pendingSummary: { ...state.pendingSummary, minimized: true },
      };

    case "summary/cancel":
      return { ...state, pendingSummary: null };

    case "summary/setPending":
      return { ...state, pendingSummary: action.payload.pending };

    case "summary/complete":
      return { ...state, pendingSummary: null };

    case "template/add":
      return {
        ...state,
        templates: [...state.templates, action.payload.template],
      };

    case "template/replaceId": {
      const { localId, serverTemplate } = action.payload;
      const nextActive = { ...state.activeTemplateIds };
      if (nextActive[serverTemplate.retroType] === localId) {
        nextActive[serverTemplate.retroType] = serverTemplate.id;
      }
      return {
        ...state,
        templates: state.templates.map((t) =>
          t.id === localId ? serverTemplate : t,
        ),
        activeTemplateIds: nextActive,
      };
    }

    case "template/update":
      return {
        ...state,
        templates: state.templates.map((t) =>
          t.id === action.payload.id
            ? { ...t, ...action.payload.patch, updatedAt: new Date().toISOString() }
            : t,
        ),
      };

    case "template/delete": {
      const deleted = state.templates.find((t) => t.id === action.payload.id);
      const nextActive = { ...state.activeTemplateIds };
      // 삭제한 템플릿이 활성 상태였다면 해당 타입의 기본 템플릿으로 되돌린다
      if (deleted && nextActive[deleted.retroType] === deleted.id) {
        nextActive[deleted.retroType] = defaultTemplateId(deleted.retroType);
      }
      return {
        ...state,
        templates: state.templates.filter((t) => t.id !== action.payload.id),
        activeTemplateIds: nextActive,
      };
    }

    case "template/setActive":
      return {
        ...state,
        activeTemplateIds: {
          ...state.activeTemplateIds,
          [action.payload.retroType]: action.payload.id,
        },
      };

    case "template/resetDefault":
      return {
        ...state,
        templates: state.templates.map((t) =>
          t.retroType === action.payload.retroType && t.isDefault
            ? {
                ...t,
                content: defaultTemplateContent(action.payload.retroType, state.settings.locale),
                updatedAt: new Date().toISOString(),
              }
            : t,
        ),
      };

    case "auth/login":
      return {
        ...state,
        currentUser: action.payload.user,
        rememberMe: action.payload.rememberMe,
        // GitHub 연결 상태는 계정/세션에 종속 → 로그인 시 초기화하고 서버에서 재조회.
        github: INITIAL_GITHUB_STATE,
      };

    case "auth/logout":
      return {
        ...state,
        currentUser: null,
        rememberMe: false,
        github: INITIAL_GITHUB_STATE,
        // hydrate/entries 는 받아 둔 요약을 남기므로, 다음 계정에 보이지 않게 여기서 비운다.
        entries: action.payload.dropSummaries ? state.entries.filter((e) => !e.isSummary) : state.entries,
      };

    case "auth/updateProfile":
      if (!state.currentUser) return state;
      return {
        ...state,
        currentUser: {
          ...state.currentUser,
          ...action.payload.patch,
          // 이름을 직접 정하면 서버에도 표시 이름이 생긴다(계정 삭제 확인 문구 기준).
          ...(action.payload.patch.displayName ? { hasServerDisplayName: true } : {}),
        },
      };

    case "auth/updateUser":
      if (!state.currentUser) return state;
      return {
        ...state,
        currentUser: { ...state.currentUser, ...action.payload.patch },
      };

    default:
      return state;
  }
}

// ─── helpers ──────────────────────────────────────────────────────────────────

/** id 기준 upsert-many. 기존 항목은 서버 값으로 교체하고, 없던 항목은 추가한다. */
function mergeEntries(current: JournalEntry[], incoming: JournalEntry[], keep: Set<string>): JournalEntry[] {
  const byId = new Map(current.map((e) => [e.id, e]));
  for (const entry of incoming) {
    const prev = byId.get(entry.id);
    if (!prev) {
      // 읽는 사이 화면에서 지운 것은 되살리지 않는다.
      if (!keep.has(entry.id)) byId.set(entry.id, entry);
    } else if (keep.has(entry.id)) {
      // 저장하지 않은 글이 있다 — 서버 값으로 덮지 않는다.
      byId.set(entry.id, { ...prev, ...entry, title: prev.title, content: prev.content });
    } else if (prev.isSummary && entry.isSummary && !(isGenerating(prev) && !isGenerating(entry))) {
      // GET /entries/paginated 의 EntryResponse 에는 editedContent 짝 필드가 없어
      // (SummaryResponse 에만 존재) 이 응답의 content 가 사용자 편집본을 반영하는지
      // AI 원본인지 계약상 불명확하다 — 이미 아는 본문(로컬에 정확히 반영돼 있는
      // 값)을 목록 재조회로 퇴화시키지 않도록 content 는 항상 기존 값을 보존한다.
      // 실제 편집/되돌리기/재생성 갱신은 entry/upsert(PATCH·SSE 재조회)가 담당한다.
      // 단, 만드는 중이던 요약이 그사이 끝났으면 로컬 본문은 옛 글이므로 새 글을 받는다.
      byId.set(entry.id, { ...prev, ...entry, content: prev.content });
    } else {
      byId.set(entry.id, { ...prev, ...entry });
    }
  }
  return [...byId.values()];
}

const isGenerating = (e: JournalEntry) => e.status === "pending" || e.status === "in_progress";

/** id 기준 중복 제거(마지막 항목 우선) — loadTodosForRange 의 청크 병합과 동일한 정책. */
function dedupeTodosById(todos: Todo[]): Todo[] {
  const byId = new Map<string, Todo>();
  for (const todo of todos) byId.set(todo.id, todo);
  return [...byId.values()];
}

function createTodo(
  title: string,
  dateKey: string,
  status: Todo["status"] = "not-start",
  description = "",
  id?: string,
  startTime?: string | null,
  endTime?: string | null,
  recurrenceRule?: Todo["recurrenceRule"],
  tags?: string[],
  dueDate?: string | null,
): Todo {
  const now = new Date().toISOString();
  return {
    id: id ?? createId("todo"),
    title,
    completed: status === "done",
    dateKey,
    createdAt: now,
    completedAt: status === "done" ? now : null,
    status,
    description,
    startTime: startTime ?? null,
    endTime: endTime ?? null,
    calendarLinked: false,
    calendarPushStatus: null,
    isVirtual: false,
    seriesId: null,
    originalDateKey: null,
    recurrenceRule: recurrenceRule ?? null,
    tags: tags ?? [],
    dueDate: dueDate ?? null,
  };
}

function applyTodoPatch(
  todo: Todo,
  patch: Partial<
    Pick<
      Todo,
      "title" | "status" | "description" | "dateKey" | "startTime" | "endTime" | "tags" | "dueDate"
    >
  >,
): Todo {
  const nextStatus = patch.status ?? todo.status;
  const becameDone = nextStatus === "done" && todo.status !== "done";
  const leftDone = nextStatus !== "done" && todo.status === "done";

  return {
    ...todo,
    ...patch,
    status: nextStatus,
    completed: nextStatus === "done",
    completedAt: becameDone
      ? new Date().toISOString()
      : leftDone
        ? null
        : todo.completedAt,
  };
}

export function ensureSettings(
  partial: Partial<AppState["settings"]> | undefined,
): AppState["settings"] {
  if (!partial) return { ...DEFAULT_SETTINGS };
  return {
    locale: partial.locale ?? DEFAULT_SETTINGS.locale,
    autoSummary: {
      ...DEFAULT_SETTINGS.autoSummary,
      ...(partial.autoSummary ?? {}),
    },
    notificationRetentionDays:
      partial.notificationRetentionDays ??
      DEFAULT_SETTINGS.notificationRetentionDays,
    // 지난/앞으로로 나누기 전에 저장된 상태에는 이 필드가 없다 — 예전 값을 이관해 읽는다.
    todoBoardRange:
      partial.todoBoardRange ?? readTodoBoardRange(DEFAULT_SETTINGS.todoBoardRange),
    lastScheduleCheckAt:
      partial.lastScheduleCheckAt ?? DEFAULT_SETTINGS.lastScheduleCheckAt,
    weekStart: partial.weekStart ?? DEFAULT_SETTINGS.weekStart,
    workSchedule: partial.workSchedule ?? DEFAULT_SETTINGS.workSchedule,
    defaultTodoMinutes:
      partial.defaultTodoMinutes ?? DEFAULT_SETTINGS.defaultTodoMinutes,
    dayEndReminder: partial.dayEndReminder ?? DEFAULT_SETTINGS.dayEndReminder,
    notificationPrefs: {
      ...DEFAULT_SETTINGS.notificationPrefs,
      ...(partial.notificationPrefs ?? {}),
    },
    quietHours: partial.quietHours ?? DEFAULT_SETTINGS.quietHours,
    emailDigest: partial.emailDigest ?? DEFAULT_SETTINGS.emailDigest,
    uiPreferences: partial.uiPreferences ?? DEFAULT_SETTINGS.uiPreferences,
    calendarAutoPushTodo:
      partial.calendarAutoPushTodo ?? DEFAULT_SETTINGS.calendarAutoPushTodo,
    calendarAutoDeleteTodo:
      partial.calendarAutoDeleteTodo ?? DEFAULT_SETTINGS.calendarAutoDeleteTodo,
    spellCheck: partial.spellCheck ?? DEFAULT_SETTINGS.spellCheck,
  };
}

// re-exports so other modules can import these from one place
export type { JournalEntry, NotificationItem };
