import { ensureSettings } from "@/app/model/reducer";
import { DEFAULT_SETTINGS } from "@/app/model/settings";
import type { PersistedAppState } from "@/app/model/types";
import { DEFAULT_ACTIVE_TEMPLATE_IDS, DEFAULT_TEMPLATES } from "@/entities/template";

const STORAGE_KEY = "archive-app-state-v6";

export function loadAppState(fallback: PersistedAppState): PersistedAppState {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return fallback;
    }

    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;

    return {
      todos: Array.isArray(parsed.todos) ? parsed.todos : fallback.todos,
      entries: Array.isArray(parsed.entries)
        ? parsed.entries
        : fallback.entries,
      folders: Array.isArray(parsed.folders) ? parsed.folders : fallback.folders,
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : fallback.notifications,
      settings: ensureSettings(parsed.settings ?? DEFAULT_SETTINGS),
      pendingSummary: parsed.pendingSummary ?? null,
      currentUser: parsed.currentUser ?? null,
      rememberMe: parsed.rememberMe ?? false,
      templates: Array.isArray(parsed.templates)
        ? parsed.templates
        : DEFAULT_TEMPLATES,
      activeTemplateIds: {
        ...DEFAULT_ACTIVE_TEMPLATE_IDS,
        ...(parsed.activeTemplateIds ?? {}),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveAppState(state: PersistedAppState) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 용량 초과(대개 mock 프로필 사진 data URL) — 사진만 빼고 다시 저장해 나머지 상태는 지킨다.
    const avatar = state.currentUser?.avatarUrl;
    if (state.currentUser && avatar?.startsWith("data:")) {
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ ...state, currentUser: { ...state.currentUser, avatarUrl: null } }),
        );
      } catch {
        /* 그래도 실패하면 이번 저장은 건너뛴다 */
      }
    }
  }
}
