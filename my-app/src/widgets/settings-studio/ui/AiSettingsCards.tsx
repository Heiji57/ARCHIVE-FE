/**
 * AI 설정·학습·기억·예약 (지시서 4장 끝, 5.4).
 *  - GET/PATCH /ai/settings (PUT 아님 — 보낸 필드만)
 *  - 학습: learningEnabled 토글, DELETE /ai/learning, GET /ai/usage 의 learning 비율
 *  - 기억: GET/POST /ai/memories, DELETE /ai/memories/{id} (AI_MEMORY_LIMIT_EXCEEDED)
 *  - 예약: GET/POST /ai/schedules, PATCH/DELETE /ai/schedules/{id} (AI_SCHEDULE_LIMIT_EXCEEDED)
 *    실행 결과는 schedule 알림(링크 ai_conversation)으로 온다.
 * 기억·예약 prompt 는 사용자가 쓴 글이지만, 다른 곳과 같게 텍스트로만 보여 준다.
 */
import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { useServerFeature } from "@/app/providers/useServerFeature";
import type { AiMemory, AiSchedule, AiSettings, AiUsage } from "@/entities/ai/model/types";
import {
  apiClearAiLearning,
  apiCreateAiMemory,
  apiCreateAiSchedule,
  apiDeleteAiMemory,
  apiDeleteAiSchedule,
  apiErrorMessageKey,
  apiGetAiSettings,
  apiGetAiUsage,
  apiListAiMemories,
  apiListAiSchedules,
  apiPatchAiSettings,
  apiUpdateAiSchedule,
  isApiError,
} from "@/shared/api";
import { LOCALE_TAG } from "@/shared/lib/date";
import { useTranslation, type TranslationKey } from "@/shared/lib/i18n";
import { ConfirmModal, ServerOnlyNotice } from "@/shared/ui";
import { SettingRow } from "./SettingRow";

function useErrorText() {
  const { t } = useTranslation();
  return useCallback(
    (e: unknown) => {
      const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
      return key ? t(key) : t("auth.error.network");
    },
    [t],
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

const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

export function AiSettingsCard() {
  const enabled = useServerFeature();
  const { t } = useTranslation();
  if (!enabled) return <ServerOnlyNotice message={t("integration.serverOnly")} />;
  return (
    <div className="data-cards">
      <AiPreferences />
      <AiMemories />
      <AiSchedules />
    </div>
  );
}

// ─── 설정·학습 ──────────────────────────────────────────────────────────────

const TOOL_ROWS: Array<{ key: keyof AiSettings["tools"]; labelKey: TranslationKey }> = [
  { key: "calendar", labelKey: "aiSettings.tools.calendar" },
  { key: "todo", labelKey: "aiSettings.tools.todo" },
  { key: "retro", labelKey: "aiSettings.tools.retro" },
  { key: "github", labelKey: "aiSettings.tools.github" },
];

function AiPreferences() {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const [s, setS] = useState<AiSettings | null>(null);
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clearOpen, setClearOpen] = useState(false);

  const loadUsage = useCallback(() => {
    apiGetAiUsage()
      .then(setUsage)
      .catch(() => setUsage(null));
  }, []);

  useEffect(() => {
    apiGetAiSettings()
      .then(setS)
      .catch((e) => setError(errorText(e)));
    loadUsage();
  }, [errorText, loadUsage]);

  const patch = async (p: Partial<Omit<AiSettings, "confirmMode">>) => {
    if (!s) return;
    const prev = s;
    setS({ ...s, ...p, tools: { ...s.tools, ...(p.tools ?? {}) } }); // 낙관적
    setError(null);
    try {
      setS(await apiPatchAiSettings(p));
    } catch (e) {
      setS(prev);
      setError(errorText(e));
    }
  };

  if (!s) {
    return (
      <div className="settings-card manage-list">
        <p className="setting-row-desc">{error ?? t("common.loading")}</p>
      </div>
    );
  }

  const l = usage?.learning;

  return (
    <div className="settings-card settings-list">
      <SettingRow label={t("aiSettings.pet")} description={t("aiSettings.petHint")}>
        <Switch on={s.petEnabled} label={t("aiSettings.pet")} onToggle={() => void patch({ petEnabled: !s.petEnabled })} />
      </SettingRow>
      {TOOL_ROWS.map(({ key, labelKey }) => (
        <SettingRow key={key} label={t(labelKey)}>
          <Switch
            on={s.tools[key]}
            label={t(labelKey)}
            onToggle={() => void patch({ tools: { ...s.tools, [key]: !s.tools[key] } })}
          />
        </SettingRow>
      ))}
      <SettingRow label={t("aiSettings.answerLength")}>
        <div className="setting-seg" role="group" aria-label={t("aiSettings.answerLength")}>
          {(["short", "normal", "detail"] as const).map((v) => (
            <button
              key={v}
              type="button"
              className="setting-seg-btn"
              data-active={s.answerLength === v}
              aria-pressed={s.answerLength === v}
              onClick={() => void patch({ answerLength: v })}
            >
              {t(`aiSettings.answerLength.${v}`)}
            </button>
          ))}
        </div>
      </SettingRow>
      <SettingRow label={t("aiSettings.deepSearch")} description={t("aiSettings.deepSearchHint")}>
        <Switch on={s.deepSearch} label={t("aiSettings.deepSearch")} onToggle={() => void patch({ deepSearch: !s.deepSearch })} />
      </SettingRow>
      <SettingRow label={t("aiSettings.memory")} description={t("aiSettings.memoryHint")}>
        <Switch on={s.memoryEnabled} label={t("aiSettings.memory")} onToggle={() => void patch({ memoryEnabled: !s.memoryEnabled })} />
      </SettingRow>
      <SettingRow label={t("aiSettings.retention")} description={t("aiSettings.retentionHint")}>
        <div className="setting-seg" role="group" aria-label={t("aiSettings.retention")}>
          {([0, 30, 90, 365] as const).map((v) => (
            <button
              key={v}
              type="button"
              className="setting-seg-btn"
              data-active={s.retentionDays === v}
              aria-pressed={s.retentionDays === v}
              onClick={() => void patch({ retentionDays: v })}
            >
              {v === 0 ? t("aiSettings.retention.none") : t("aiSettings.retention.days", { n: v })}
            </button>
          ))}
        </div>
      </SettingRow>
      <SettingRow label={t("aiSettings.learning")} description={t("aiSettings.learningHint")}>
        <Switch
          on={s.learningEnabled}
          label={t("aiSettings.learning")}
          onToggle={() => void patch({ learningEnabled: !s.learningEnabled })}
        />
      </SettingRow>
      {l ? (
        <SettingRow
          label={t("aiSettings.learningStats")}
          description={t("aiSettings.learningStatsHint", {
            shown: l.shown,
            applied: l.applied,
            dismissed: l.dismissed,
            undone: l.undone,
            done: l.doneAfterApply,
          })}
        >
          <span className="manage-meta">
            {t("aiSettings.learningRates", {
              accept: pct(l.acceptRate),
              undo: pct(l.undoRate),
              done: pct(l.doneAfterApplyRate),
            })}
          </span>
        </SettingRow>
      ) : null}
      <SettingRow label={t("aiSettings.clearLearning")} description={t("aiSettings.clearLearningHint")}>
        <button type="button" className="btn btn-utility" onClick={() => setClearOpen(true)}>
          {t("aiSettings.clearLearning")}
        </button>
      </SettingRow>
      {error ? (
        <p className="profile-error" role="alert">
          {error}
        </p>
      ) : null}
      <ConfirmModal
        open={clearOpen}
        tone="danger"
        title={t("aiSettings.clearLearningTitle")}
        message={t("aiSettings.clearLearningHint")}
        confirmLabel={t("aiSettings.clearLearning")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => {
          setClearOpen(false);
          apiClearAiLearning()
            .then(loadUsage)
            .catch((e) => setError(errorText(e)));
        }}
        onCancel={() => setClearOpen(false)}
      />
    </div>
  );
}

// ─── 기억 ───────────────────────────────────────────────────────────────────

function AiMemories() {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const [items, setItems] = useState<AiMemory[] | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    apiListAiMemories()
      .then(setItems)
      .catch((e) => setError(errorText(e)));
  }, [errorText]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      load();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <div className="settings-card manage-list">
      <div>
        <p className="setting-row-label">{t("aiSettings.memories")}</p>
        <p className="setting-row-desc">{t("aiSettings.memoriesHint")}</p>
      </div>
      {items?.length === 0 ? <p className="manage-meta">{t("common.empty")}</p> : null}
      {items?.map((m) => (
        <div key={m.id} className="manage-row">
          <span className="manage-title ai-plain">{m.text}</span>
          <button
            type="button"
            className="btn-icon"
            aria-label={t("common.delete")}
            onClick={() => void run(() => apiDeleteAiMemory(m.id))}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <form
        className="manage-row"
        onSubmit={(e) => {
          e.preventDefault();
          const v = text.trim();
          if (!v) return;
          void run(async () => {
            await apiCreateAiMemory(v);
            setText("");
          });
        }}
      >
        <input
          className="archive-input manage-name"
          placeholder={t("aiSettings.memoryPlaceholder")}
          value={text}
          maxLength={500}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn btn-utility" disabled={!text.trim()}>
          {t("calendars.add")}
        </button>
      </form>
      {error ? (
        <p className="profile-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

// ─── 예약 ───────────────────────────────────────────────────────────────────

function AiSchedules() {
  const { t, locale } = useTranslation();
  const errorText = useErrorText();
  const [items, setItems] = useState<AiSchedule[] | null>(null);
  const [prompt, setPrompt] = useState("");
  const [unit, setUnit] = useState<"day" | "week">("day");
  const [weekdays, setWeekdays] = useState<number[]>([1]);
  const [at, setAt] = useState("08:30");
  const [error, setError] = useState<string | null>(null);

  // 0(일)~6(토) — api.yaml AiScheduleRepeat.weekdays
  const dayName = (d: number) =>
    new Intl.DateTimeFormat(LOCALE_TAG[locale], { weekday: "short" }).format(new Date(2024, 0, 7 + d, 12));

  const load = useCallback(() => {
    apiListAiSchedules()
      .then(setItems)
      .catch((e) => setError(errorText(e)));
  }, [errorText]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      load();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const describe = (s: AiSchedule) =>
    s.repeat.unit === "day"
      ? t("aiSettings.schedule.daily", { at: s.repeat.at })
      : t("aiSettings.schedule.weekly", {
          days: (s.repeat.weekdays ?? []).map(dayName).join(", "),
          at: s.repeat.at,
        });

  return (
    <div className="settings-card manage-list">
      <div>
        <p className="setting-row-label">{t("aiSettings.schedules")}</p>
        <p className="setting-row-desc">{t("aiSettings.schedulesHint")}</p>
      </div>
      {items?.length === 0 ? <p className="manage-meta">{t("common.empty")}</p> : null}
      {items?.map((s) => (
        <div key={s.id} className="manage-row">
          <span className="manage-title ai-plain">{s.prompt}</span>
          <span className="manage-meta">{describe(s)}</span>
          <Switch
            on={s.enabled}
            label={t("aiSettings.schedule.enabled")}
            onToggle={() => void run(() => apiUpdateAiSchedule(s.id, { enabled: !s.enabled }))}
          />
          <button
            type="button"
            className="btn-icon"
            aria-label={t("common.delete")}
            onClick={() => void run(() => apiDeleteAiSchedule(s.id))}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <form
        className="ai-schedule-form"
        onSubmit={(e) => {
          e.preventDefault();
          const p = prompt.trim();
          if (!p || (unit === "week" && weekdays.length === 0)) return;
          void run(async () => {
            await apiCreateAiSchedule({
              prompt: p,
              repeat: unit === "day" ? { unit, at } : { unit, weekdays: [...weekdays].sort(), at },
            });
            setPrompt("");
          });
        }}
      >
        <textarea
          className="archive-input"
          rows={2}
          maxLength={1000}
          placeholder={t("aiSettings.schedule.placeholder")}
          aria-label={t("aiSettings.schedule.placeholder")}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <div className="manage-row">
          <div className="setting-seg" role="group" aria-label={t("aiSettings.schedule.repeat")}>
            {(["day", "week"] as const).map((u) => (
              <button
                key={u}
                type="button"
                className="setting-seg-btn"
                data-active={unit === u}
                aria-pressed={unit === u}
                onClick={() => setUnit(u)}
              >
                {t(`aiSettings.schedule.unit.${u}`)}
              </button>
            ))}
          </div>
          {unit === "week" ? (
            <div className="setting-seg" role="group" aria-label={t("aiSettings.schedule.weekdays")}>
              {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                <button
                  key={d}
                  type="button"
                  className="setting-seg-btn"
                  data-active={weekdays.includes(d)}
                  aria-pressed={weekdays.includes(d)}
                  onClick={() =>
                    setWeekdays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))
                  }
                >
                  {dayName(d)}
                </button>
              ))}
            </div>
          ) : null}
          <input
            type="time"
            className="archive-input ai-schedule-time"
            aria-label={t("aiSettings.schedule.at")}
            value={at}
            onChange={(e) => setAt(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-utility"
            disabled={!prompt.trim() || (unit === "week" && weekdays.length === 0)}
          >
            {t("calendars.add")}
          </button>
        </div>
      </form>
      {error ? (
        <p className="profile-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
