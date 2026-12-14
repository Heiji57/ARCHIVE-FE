import { useCallback, useMemo } from "react";
import type { AppSettings, NotificationPrefs } from "@/app/model/settings";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { isDemoMode } from "@/shared/lib/demoMode";
import { DEFAULT_LOCAL_PREFS, useLocalPrefs, type LocalPrefs } from "./localPrefs";

/**
 * 설정 시트가 읽고 쓰는 값(LocalPrefs 모양).
 * 설정 값은 데모와 실제 모두 AppState.settings 에서 읽고 `patchSettings` 로 쓴다.
 * - 실제 모드: 해당 섹션에만 PATCH 한다(PATCH /settings/general·work·notifications — api.yaml).
 * - 데모(`?demo=true`): 같은 상태가 화면 안에서만 바뀐다(patchSettings 는 데모에서 서버를 부르지 않는다).
 * 그래서 캘린더의 주 시작 요일 등 다른 위젯도 같은 값을 읽는다.
 * AI 비서 값(tools, confirm, deep, len, memo, sched, aiKeep)은 서버가 `/ai/*` 로 따로 두므로
 * 실제 모드에서는 기본값이고 SectionAi 가 useAiSettings 로 읽는다. 데모에서는 화면 안 상태(localPrefs.ts).
 */

const DEFAULT_WORK = { from: "09:00", to: "18:00" };

function str(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

/** 서버 설정 → 시트 값. uiPreferences 의 키는 api.yaml PatchGeneralSettingsRequest 설명을 따른다. */
export function prefsFromSettings(s: AppSettings): LocalPrefs {
  const ui = s.uiPreferences;
  const days = [...s.workSchedule.days].sort((a, b) => a - b);
  const hours = days.length > 0 ? s.workSchedule.perDay?.[String(days[0])] : undefined;
  const tab = str(ui.startTab);
  const done = str(ui.doneDisplay);
  const fmt = str(ui.timeFormat);
  return {
    ...DEFAULT_LOCAL_PREFS,
    startTab: tab === "ai" || tab === "todos" || tab === "retro" || tab === "calendar" ? tab : "calendar",
    timeFmt: fmt === "24h" ? "24" : "12",
    weekStart: s.weekStart,
    days,
    wFrom: hours?.from ?? DEFAULT_WORK.from,
    wTo: hours?.to ?? DEFAULT_WORK.to,
    dur: s.defaultTodoMinutes,
    done: done === "keep" || done === "hide" ? done : "dim",
    dayEnd: s.dayEndReminder.enabled,
    dayEndAt: s.dayEndReminder.at,
    folder: str(ui.defaultRetroFolderId) ?? "",
    noti: {
      due: s.notificationPrefs.due,
      sum: s.notificationPrefs.summary,
      sched: s.notificationPrefs.schedule,
      link: s.notificationPrefs.sync,
    },
    browser: ui.browserNotifications === "on" ? "on" : "ask",
    dnd: s.quietHours.enabled,
    dndFrom: s.quietHours.from,
    dndTo: s.quietHours.to,
    mail: s.emailDigest === "weekly",
  };
}

/** 시트 값의 바뀐 부분 → 서버 설정 patch(PATCH /settings/* 에 섹션별로 나뉘어 간다). */
export function settingsPatchFromPrefs(patch: Partial<LocalPrefs>, cur: AppSettings): Partial<AppSettings> {
  const out: Partial<AppSettings> = {};
  const ui: Record<string, unknown> = {};

  if (patch.startTab !== undefined) ui.startTab = patch.startTab;
  if (patch.timeFmt !== undefined) ui.timeFormat = patch.timeFmt === "24" ? "24h" : "12h";
  if (patch.done !== undefined) ui.doneDisplay = patch.done;
  if (patch.folder !== undefined) ui.defaultRetroFolderId = patch.folder === "" ? null : patch.folder;
  if (patch.browser !== undefined) ui.browserNotifications = patch.browser;
  if (Object.keys(ui).length > 0) {
    // 서버는 보낸 키만 병합하고 null 인 키를 지운다. 로컬 상태도 같은 규칙으로 맞춘다.
    const merged: Record<string, unknown> = { ...cur.uiPreferences };
    for (const [k, v] of Object.entries(ui)) {
      if (v === null) delete merged[k];
      else merged[k] = v;
    }
    out.uiPreferences = merged;
  }

  if (patch.weekStart !== undefined) out.weekStart = patch.weekStart;

  if (patch.days !== undefined || patch.wFrom !== undefined || patch.wTo !== undefined) {
    const base = prefsFromSettings(cur);
    const days = [...(patch.days ?? base.days)].sort((a, b) => a - b);
    const from = patch.wFrom ?? base.wFrom;
    const to = patch.wTo ?? base.wTo;
    // 서버 규칙: from < to. 요일마다 같은 시간을 쓴다(4번 화면은 모든 날 같은 시간).
    if (from < to) {
      out.workSchedule = {
        days,
        perDay: Object.fromEntries(days.map((d) => [String(d), { from, to }])),
      };
    } else if (patch.days !== undefined) {
      out.workSchedule = { days };
    }
  }
  if (patch.dur !== undefined) out.defaultTodoMinutes = Math.min(480, Math.max(15, patch.dur));
  if (patch.dayEnd !== undefined || patch.dayEndAt !== undefined) {
    out.dayEndReminder = {
      enabled: patch.dayEnd ?? cur.dayEndReminder.enabled,
      at: patch.dayEndAt ?? cur.dayEndReminder.at,
    };
  }

  if (patch.noti !== undefined) {
    const next: NotificationPrefs = {
      ...cur.notificationPrefs,
      due: patch.noti.due,
      summary: patch.noti.sum,
      schedule: patch.noti.sched,
      sync: patch.noti.link,
    };
    out.notificationPrefs = next;
  }
  if (patch.dnd !== undefined || patch.dndFrom !== undefined || patch.dndTo !== undefined) {
    out.quietHours = {
      enabled: patch.dnd ?? cur.quietHours.enabled,
      from: patch.dndFrom ?? cur.quietHours.from,
      to: patch.dndTo ?? cur.quietHours.to,
    };
  }
  if (patch.mail !== undefined) out.emailDigest = patch.mail ? "weekly" : "off";
  return out;
}

/** AI 비서 값 — 데모에서는 화면 안 상태(localPrefs.ts), 실제 모드에서는 `/ai/*` (useAiSettings). */
const AI_KEYS = ["tools", "confirm", "deep", "len", "memo", "sched", "aiKeep"] as const;

export function usePrefs(): [LocalPrefs, (patch: Partial<LocalPrefs>) => void] {
  const demo = isDemoMode();
  const [local, setLocal] = useLocalPrefs();
  const { state, patchSettings } = useArchiveApp();
  const settings = state.settings;
  const fromSettings = useMemo(() => prefsFromSettings(settings), [settings]);
  const merged = useMemo<LocalPrefs>(() => {
    if (!demo) return fromSettings;
    const ai = Object.fromEntries(AI_KEYS.map((k) => [k, local[k]]));
    return { ...fromSettings, ...ai };
  }, [demo, fromSettings, local]);
  const set = useCallback(
    (patch: Partial<LocalPrefs>) => {
      const aiPatch = Object.fromEntries(Object.entries(patch).filter(([k]) => (AI_KEYS as readonly string[]).includes(k)));
      if (demo && Object.keys(aiPatch).length > 0) setLocal(aiPatch as Partial<LocalPrefs>);
      // 데모에서도 같은 설정 상태(AppState.settings)에 적는다 — patchSettings 는 데모에서 서버를 부르지 않는다.
      const next = settingsPatchFromPrefs(patch, settings);
      if (Object.keys(next).length > 0) patchSettings(next);
    },
    [demo, settings, patchSettings, setLocal],
  );
  return [merged, set];
}
