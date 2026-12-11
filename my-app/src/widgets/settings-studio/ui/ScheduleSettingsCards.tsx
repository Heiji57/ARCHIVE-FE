/**
 * 백엔드 리디자인으로 생긴 서버 설정 행들.
 *  - PATCH /settings/general       : weekStart
 *  - PATCH /settings/work          : workSchedule, defaultTodoMinutes, dayEndReminder
 *  - PATCH /settings/notifications : notificationPrefs, quietHours, emailDigest
 * 각 변경은 patchSettings 로 보내고, 큐가 해당 섹션에만 PATCH 한다(다른 섹션 값은 그대로).
 */
import { useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import type {
  EmailDigest,
  NotificationPrefs,
  WeekStart,
} from "@/app/model/settings";
import { LOCALE_TAG } from "@/shared/lib/date";
import { useTranslation, type TranslationKey } from "@/shared/lib/i18n";
import { SettingRow } from "./SettingRow";

/** api.yaml PatchWorkSettingsRequest.defaultTodoMinutes 범위. */
const MIN_TODO_MINUTES = 15;
const MAX_TODO_MINUTES = 480;

/** 0=일 … 6=토 요일 짧은 이름. 2024-01-07 은 일요일. */
function weekdayShort(locale: keyof typeof LOCALE_TAG, day: number): string {
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], { weekday: "short" }).format(
    new Date(2024, 0, 7 + day, 12),
  );
}

function Switch({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className="ios-toggle"
      data-on={on}
      onClick={onToggle}
    />
  );
}

function Seg<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="setting-seg" role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="setting-seg-btn"
          data-active={o.value === value}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 주 시작 요일 — 통계(이번 주)·주간 요약 기간·캘린더 주 보기 기준. */
export function WeekStartRow() {
  const { state, patchSettings } = useArchiveApp();
  const { t, locale } = useTranslation();
  return (
    <SettingRow
      label={t("settings.weekStart.label")}
      description={t("settings.weekStart.hint")}
    >
      <Seg<WeekStart>
        ariaLabel={t("settings.weekStart.label")}
        value={state.settings.weekStart}
        options={[
          { value: "mon", label: weekdayShort(locale, 1) },
          { value: "sun", label: weekdayShort(locale, 0) },
        ]}
        onChange={(weekStart) => patchSettings({ weekStart })}
      />
    </SettingRow>
  );
}

/**
 * 일하는 요일·시간, 할 일 기본 길이, 하루 마감 알림.
 * 입력 초안(useState)이 서버 하이드레이션 값을 놓치지 않게 저장된 값이 바뀌면 다시 마운트한다.
 */
export function WorkScheduleRows() {
  const { state } = useArchiveApp();
  const s = state.settings;
  const key = `${JSON.stringify(s.workSchedule)}|${s.defaultTodoMinutes}`;
  return <WorkScheduleRowsInner key={key} />;
}

function WorkScheduleRowsInner() {
  const { state, patchSettings } = useArchiveApp();
  const { t, locale } = useTranslation();
  const ws = state.settings.workSchedule;
  // perDay 가 없으면 서버 기본 시간을 쓴다 — FE 는 요일별 시간을 따로 편집하지 않고 한 시간대로 맞춘다.
  const firstDay = ws.days[0];
  const firstHours =
    firstDay !== undefined ? ws.perDay?.[String(firstDay)] : undefined;
  const [from, setFrom] = useState(firstHours?.from ?? "09:00");
  const [to, setTo] = useState(firstHours?.to ?? "18:00");
  const [minutes, setMinutes] = useState(state.settings.defaultTodoMinutes);
  const reminder = state.settings.dayEndReminder;
  // 요일 순서는 weekStart 를 따른다.
  const order =
    state.settings.weekStart === "sun" ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];

  /** 시간을 바꿀 때 — 모든 일하는 요일에 같은 시간을 적용한다(화면 안내와 같음). */
  const saveSchedule = (days: number[], f = from, tt = to) => {
    if (f >= tt) return; // 서버 규칙: from < to (자정 넘는 근무는 범위 밖)
    const sorted = [...days].sort((a, b) => a - b);
    const perDay = Object.fromEntries(sorted.map((d) => [String(d), { from: f, to: tt }]));
    patchSettings({ workSchedule: { days: sorted, perDay } });
  };

  /** 요일 하나를 켜고 끌 때 — 다른 요일의 요일별 시간(perDay)은 그대로 둔다. */
  const toggleDay = (d: number) => {
    const on = ws.days.includes(d);
    const days = (on ? ws.days.filter((x) => x !== d) : [...ws.days, d]).sort((a, b) => a - b);
    const perDay = { ...(ws.perDay ?? {}) };
    if (on) delete perDay[String(d)];
    else if (from < to) perDay[String(d)] = { from, to };
    patchSettings({
      workSchedule: Object.keys(perDay).length > 0 ? { days, perDay } : { days },
    });
  };

  return (
    <>
      <SettingRow
        label={t("settings.work.days.label")}
        description={t("settings.work.days.hint")}
        stacked
      >
        <div className="setting-seg" role="group" aria-label={t("settings.work.days.label")}>
          {order.map((d) => {
            const on = ws.days.includes(d);
            return (
              <button
                key={d}
                type="button"
                className="setting-seg-btn"
                data-active={on}
                aria-pressed={on}
                onClick={() => toggleDay(d)}
              >
                {weekdayShort(locale, d)}
              </button>
            );
          })}
        </div>
      </SettingRow>
      <SettingRow
        label={t("settings.work.hours.label")}
        description={from >= to ? t("settings.work.hours.invalid") : t("settings.work.hours.hint")}
      >
        <div className="notif-retention-box">
          <input
            type="time"
            className="notif-retention-input settings-time-input"
            aria-label={t("settings.work.hours.from")}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            onBlur={() => saveSchedule(ws.days, from, to)}
          />
          <span className="notif-retention-unit">–</span>
          <input
            type="time"
            className="notif-retention-input settings-time-input"
            aria-label={t("settings.work.hours.to")}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            onBlur={() => saveSchedule(ws.days, from, to)}
          />
        </div>
      </SettingRow>
      <SettingRow
        label={t("settings.work.defaultMinutes.label")}
        description={t("settings.work.defaultMinutes.hint")}
        htmlFor="settings-default-minutes"
      >
        <div className="notif-retention-box">
          <input
            id="settings-default-minutes"
            type="number"
            min={MIN_TODO_MINUTES}
            max={MAX_TODO_MINUTES}
            step={5}
            className="notif-retention-input"
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value) || 0)}
            onBlur={() => {
              const clamped = Math.max(
                MIN_TODO_MINUTES,
                Math.min(MAX_TODO_MINUTES, minutes || 30),
              );
              setMinutes(clamped);
              if (clamped !== state.settings.defaultTodoMinutes)
                patchSettings({ defaultTodoMinutes: clamped });
            }}
          />
          <span className="notif-retention-unit">{t("settings.work.defaultMinutes.unit")}</span>
        </div>
      </SettingRow>
      <SettingRow
        label={t("settings.work.dayEnd.label")}
        description={t("settings.work.dayEnd.hint")}
      >
        <div className="notif-retention-box">
          {reminder.enabled ? (
            <input
              type="time"
              className="notif-retention-input settings-time-input"
              aria-label={t("settings.work.dayEnd.label")}
              defaultValue={reminder.at}
              onBlur={(e) => {
                if (e.target.value && e.target.value !== reminder.at)
                  patchSettings({ dayEndReminder: { enabled: true, at: e.target.value } });
              }}
            />
          ) : null}
          <Switch
            on={reminder.enabled}
            label={t("settings.work.dayEnd.label")}
            onToggle={() =>
              patchSettings({ dayEndReminder: { ...reminder, enabled: !reminder.enabled } })
            }
          />
        </div>
      </SettingRow>
    </>
  );
}

const PREF_ROWS: Array<{ key: keyof NotificationPrefs; labelKey: TranslationKey }> = [
  { key: "due", labelKey: "settings.notifPrefs.due" },
  { key: "summary", labelKey: "settings.notifPrefs.summary" },
  { key: "schedule", labelKey: "settings.notifPrefs.schedule" },
  { key: "sync", labelKey: "settings.notifPrefs.sync" },
  { key: "ai", labelKey: "settings.notifPrefs.ai" },
];

/** 알림 종류별 수신·방해 금지 시간·주간 이메일. */
export function NotificationPrefRows() {
  const { state, patchSettings } = useArchiveApp();
  const { t } = useTranslation();
  const prefs = state.settings.notificationPrefs;
  const quiet = state.settings.quietHours;

  const [quietError, setQuietError] = useState(false);
  const saveQuiet = (next: typeof quiet) => {
    if (next.enabled && next.from === next.to) {
      setQuietError(true); // 시작과 끝이 같으면 저장하지 않고 안내한다.
      return;
    }
    setQuietError(false);
    patchSettings({ quietHours: next });
  };

  return (
    <>
      {PREF_ROWS.map(({ key, labelKey }) => (
        <SettingRow key={key} label={t(labelKey)}>
          <Switch
            on={prefs[key]}
            label={t(labelKey)}
            onToggle={() =>
              patchSettings({ notificationPrefs: { ...prefs, [key]: !prefs[key] } })
            }
          />
        </SettingRow>
      ))}
      <SettingRow
        label={t("settings.quietHours.label")}
        description={quietError ? t("settings.quietHours.same") : t("settings.quietHours.hint")}
      >
        <div className="notif-retention-box">
          {quiet.enabled ? (
            <>
              <input
                type="time"
                className="notif-retention-input settings-time-input"
                aria-label={t("settings.quietHours.from")}
                defaultValue={quiet.from}
                onBlur={(e) => {
                  if (e.target.value && e.target.value !== quiet.from)
                    saveQuiet({ ...quiet, from: e.target.value });
                }}
              />
              <span className="notif-retention-unit">–</span>
              <input
                type="time"
                className="notif-retention-input settings-time-input"
                aria-label={t("settings.quietHours.to")}
                defaultValue={quiet.to}
                onBlur={(e) => {
                  if (e.target.value && e.target.value !== quiet.to)
                    saveQuiet({ ...quiet, to: e.target.value });
                }}
              />
            </>
          ) : null}
          <Switch
            on={quiet.enabled}
            label={t("settings.quietHours.label")}
            onToggle={() => saveQuiet({ ...quiet, enabled: !quiet.enabled })}
          />
        </div>
      </SettingRow>
      <SettingRow
        label={t("settings.emailDigest.label")}
        description={t("settings.emailDigest.hint")}
      >
        <Seg<EmailDigest>
          ariaLabel={t("settings.emailDigest.label")}
          value={state.settings.emailDigest}
          options={[
            { value: "off", label: t("settings.emailDigest.off") },
            { value: "weekly", label: t("settings.emailDigest.weekly") },
          ]}
          onChange={(emailDigest) => patchSettings({ emailDigest })}
        />
      </SettingRow>
    </>
  );
}
