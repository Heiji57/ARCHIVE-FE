import { isDemoMode } from "@/app/config/demo";
import { retroSeedEntries, retroSeedFolders } from "@/app/config/seed/retroSeed";
import { seedState } from "@/app/config/seedState";
import { loadAppState } from "@/app/lib/storage";
import { DEFAULT_SETTINGS, type AppSettings } from "@/app/model/settings";
import type { AppState, PersistedAppState } from "@/app/model/types";
import { INITIAL_CALENDAR_STATE } from "@/entities/calendar/model/types";
import { DEMO_GITHUB_STATE } from "@/entities/github/model/demo";
import { INITIAL_GITHUB_STATE } from "@/entities/github/model/types";
import {
  DEFAULT_ACTIVE_TEMPLATE_IDS,
  DEFAULT_TEMPLATES,
  localizeDefaultTemplates,
} from "@/entities/template";
import { USE_API } from "@/shared/api";
import { initialGuestLocale } from "@/shared/lib/i18n";

/** 데모(?demo=true)의 처음 설정 — 시안(d-settings.html)의 처음 값. 실제 모드에는 쓰지 않는다. */
const DEMO_SETTINGS: Partial<AppSettings> = {
  weekStart: "sun",
  defaultTodoMinutes: 60,
  dayEndReminder: { enabled: true, at: "21:00" },
  quietHours: { enabled: true, from: "22:00", to: "08:00" },
};

export function getInitialAppState(): AppState {
  // 데모 모드(?demo=true): localStorage 없이 시작(일회성 체험). 기본 설정·기본 템플릿과
  //   시안 데이터(app/config/seed: 할 일, 회고)를 넣는다. GitHub 은 데모용 연결 상태(entities/github/model/demo).
  // API 모드: 서버가 SoT — 목 시드나 예전 mock 버전이 localStorage 에 남긴 상태를 읽지 않는다.
  //   (예전 형식의 할 일에는 tags 가 없어 첫 렌더에서 화면 전체가 멈췄고, 로그인 전에 가짜
  //   할 일이 잠깐 보이기도 했다. 로그인하면 서버 데이터로 채운다.)
  //   데모 시드는 데모에서만 — 실제 모드에는 섞이지 않는다.
  const demo = isDemoMode();
  if (demo || USE_API) {
    const locale = initialGuestLocale();
    return {
      todos: demo ? seedState.todos.map((t) => ({ ...t, tags: [...t.tags] })) : [],
      entries: demo ? retroSeedEntries() : [],
      folders: demo ? retroSeedFolders() : [],
      notifications: [],
      settings: demo ? { ...DEFAULT_SETTINGS, ...DEMO_SETTINGS, locale } : { ...DEFAULT_SETTINGS, locale },
      pendingSummary: null,
      currentUser: null,
      rememberMe: false,
      templates: localizeDefaultTemplates(DEFAULT_TEMPLATES, locale),
      activeTemplateIds: DEFAULT_ACTIVE_TEMPLATE_IDS,
      github: demo ? DEMO_GITHUB_STATE : INITIAL_GITHUB_STATE,
      calendar: INITIAL_CALENDAR_STATE,
      lastTodoIdReplacement: null,
    };
  }

  const fallback: PersistedAppState = {
    ...seedState,
    notifications: seedState.notifications ?? [],
    settings: seedState.settings ?? { ...DEFAULT_SETTINGS },
    pendingSummary: seedState.pendingSummary ?? null,
    templates: seedState.templates ?? DEFAULT_TEMPLATES,
    activeTemplateIds:
      seedState.activeTemplateIds ?? DEFAULT_ACTIVE_TEMPLATE_IDS,
  };
  // GitHub·Calendar 상태는 영속화하지 않음(서버/세션 기반) → 항상 초기값으로 시작.
  const loaded = loadAppState(fallback);
  // 비로그인 방문자: 직접 고른 언어가 없으면 접속 지역 언어로 시작한다.
  // (로그인 사용자는 저장된 locale 을 쓰고, 서버 settings 하이드레이션이 최종 권한)
  const settings = loaded.currentUser
    ? loaded.settings
    : { ...loaded.settings, locale: initialGuestLocale() };
  return {
    ...loaded,
    settings,
    templates: localizeDefaultTemplates(loaded.templates, settings.locale),
    github: INITIAL_GITHUB_STATE,
    calendar: INITIAL_CALENDAR_STATE,
    lastTodoIdReplacement: null,
  };
}
