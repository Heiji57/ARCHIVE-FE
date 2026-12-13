import { useCallback, useEffect, useState } from "react";
import type { AiMemory, AiSchedule, AiScheduleRepeat, AiSettings, AiUsage } from "@/entities/ai/model/types";
import {
  apiClearAiLearning,
  apiCreateAiMemory,
  apiCreateAiSchedule,
  apiDeleteAiConversation,
  apiDeleteAiMemory,
  apiDeleteAiSchedule,
  apiErrorMessageKey,
  apiGetAiSettings,
  apiGetAiUsage,
  apiListAiConversations,
  apiListAiMemories,
  apiListAiSchedules,
  apiPatchAiSettings,
  apiUpdateAiSchedule,
  isApiError,
} from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import { weekdayName } from "../model/format";
import { usePetEnabled } from "../model/petEnabled";
import { useToast } from "../model/useToast";
import { Btn, Seg, TimeInput, Toggle } from "./controls";
import { Card, ListLine, Row, Sub } from "./Row";

/**
 * AI 비서 설정(실제 모드): GET/PATCH /ai/settings, /ai/memories, /ai/schedules, /ai/usage, DELETE /ai/learning.
 * - 확인 방식(confirmMode)은 서버가 "always" 하나뿐이라 고르지 않는다.
 * - 깊이 찾기(deepSearch)는 서버가 저장만 한다(대화 동작에는 아직 영향 없음).
 */
const TOOLS = [
  ["calendar", "aiSettings.tools.calendar"],
  ["todo", "aiSettings.tools.todo"],
  ["retro", "aiSettings.tools.retro"],
  ["github", "aiSettings.tools.github"],
] as const;

const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

export function SectionAiLive() {
  const { t, locale } = useTranslation();
  const toast = useToast();
  const [, setLocalPet] = usePetEnabled();
  const [s, setS] = useState<AiSettings | null>(null);
  const [memories, setMemories] = useState<AiMemory[]>([]);
  const [schedules, setSchedules] = useState<AiSchedule[]>([]);
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const [memo, setMemo] = useState("");
  const [sched, setSched] = useState<{ prompt: string; unit: "day" | "week"; at: string; days: number[] }>({ prompt: "", unit: "day", at: "09:00", days: [1] });
  const [wipe, setWipe] = useState(false);
  const [clear, setClear] = useState(false);

  const fail = useCallback(
    (e: unknown) => {
      const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
      toast(key ? t(key) : t("auth.error.network"), "warning");
    },
    [t, toast],
  );
  const loadUsage = useCallback(() => void apiGetAiUsage().then(setUsage).catch(() => setUsage(null)), []);
  useEffect(() => {
    apiGetAiSettings().then((v) => {
      setS(v);
      setLocalPet(v.petEnabled);
    }).catch(fail);
    apiListAiMemories().then(setMemories).catch(fail);
    apiListAiSchedules().then(setSchedules).catch(fail);
    loadUsage();
  }, [fail, loadUsage, setLocalPet]);

  const patch = async (p: Partial<Omit<AiSettings, "confirmMode">>) => {
    if (!s) return;
    const prev = s;
    setS({ ...s, ...p, tools: { ...s.tools, ...(p.tools ?? {}) } });
    try {
      const next = await apiPatchAiSettings(p);
      setS(next);
      if (p.petEnabled !== undefined) setLocalPet(next.petEnabled);
    } catch (e) {
      setS(prev);
      fail(e);
    }
  };

  const repeatText = (r: AiScheduleRepeat) =>
    r.unit === "day"
      ? t("aiSettings.schedule.daily", { at: r.at })
      : t("aiSettings.schedule.weekly", { days: (r.weekdays ?? []).map((d) => weekdayName(d, locale, "short")).join(", "), at: r.at });

  const addSchedule = async () => {
    const prompt = sched.prompt.trim();
    if (!prompt) return;
    const repeat: AiScheduleRepeat = sched.unit === "day" ? { unit: "day", at: sched.at } : { unit: "week", weekdays: sched.days, at: sched.at };
    try {
      const created = await apiCreateAiSchedule({ prompt, repeat });
      setSchedules((cur) => [...cur, created]);
      setSched({ ...sched, prompt: "" });
    } catch (e) {
      fail(e);
    }
  };

  if (!s) return <p className="sx-val">{t("settingsSheet.loading")}</p>;
  const learn = usage?.learning;
  const keepOpts = ([0, 30, 90, 365] as const).map((v) => [String(v), v === 0 ? t("aiSettings.retention.none") : t("aiSettings.retention.days", { n: v })] as const);
  const lenOpts = (["short", "normal", "detail"] as const).map((v) => [v, t(`aiSettings.answerLength.${v}`)] as const);

  return (
    <>
      <p className="sx-note">{t("settingsSheet.ai.note")}</p>
      <Card>
        <Row id="pet" title={t("settingsSheet.row.pet.t")} desc={t("settingsSheet.row.pet.d")}>
          <Toggle on={s.petEnabled} label={t("settingsSheet.ai.petLabel")} onChange={(v) => void patch({ petEnabled: v })} />
        </Row>
        <Row id="tools" wide title={t("settingsSheet.row.tools.t")} desc={t("settingsSheet.row.tools.d")}>
          <ul className="sx-list">
            {TOOLS.map(([k, key]) => (
              <ListLine key={k} title={t(key)}>
                <Toggle on={s.tools[k]} label={t(key)} onChange={(v) => void patch({ tools: { ...s.tools, [k]: v } })} />
              </ListLine>
            ))}
          </ul>
        </Row>
        <Row id="style" title={t("aiSettings.answerLength")} desc={t("aiSettings.deepSearchHint")}>
          <span className="sx-tr">
            <Seg value={s.answerLength} options={lenOpts} label={t("aiSettings.answerLength")} onChange={(v) => void patch({ answerLength: v })} />
            <Toggle on={s.deepSearch} label={t("aiSettings.deepSearch")} onChange={(v) => void patch({ deepSearch: v })} />
          </span>
        </Row>
      </Card>
      <Sub>{t("settingsSheet.more")}</Sub>
      <Card>
        <Row id="memo" wide title={t("aiSettings.memories")} desc={t("aiSettings.memoriesHint")}>
          <Toggle on={s.memoryEnabled} label={t("aiSettings.memory")} onChange={(v) => void patch({ memoryEnabled: v })} />
          <ul className="sx-list">
            {memories.map((m) => (
              <ListLine key={m.id} title={m.text}>
                <Btn kind="danger" onClick={() => void apiDeleteAiMemory(m.id).then(() => setMemories((c) => c.filter((x) => x.id !== m.id))).catch(fail)}>
                  {t("cal.cm.delete")}
                </Btn>
              </ListLine>
            ))}
          </ul>
          <form
            className="sx-tr"
            onSubmit={(e) => {
              e.preventDefault();
              const v = memo.trim();
              if (v) void apiCreateAiMemory(v).then((m) => { setMemories((c) => [...c, m]); setMemo(""); }).catch(fail);
            }}
          >
            <input className="sx-in" value={memo} placeholder={t("aiSettings.memoryPlaceholder")} aria-label={t("aiSettings.memories")} onChange={(e) => setMemo(e.target.value)} />
            <Btn type="submit" disabled={!memo.trim()}>{t("calendars.add")}</Btn>
          </form>
        </Row>
        <Row id="sched" wide title={t("aiSettings.schedules")} desc={t("aiSettings.schedulesHint")}>
          <ul className="sx-list">
            {schedules.map((x) => (
              <ListLine key={x.id} title={x.prompt} desc={repeatText(x.repeat)}>
                <span className="sx-tr">
                  <Toggle on={x.enabled} label={t("aiSettings.schedule.enabled")} onChange={(v) => void apiUpdateAiSchedule(x.id, { enabled: v }).then((n) => setSchedules((c) => c.map((y) => (y.id === n.id ? n : y)))).catch(fail)} />
                  <Btn kind="danger" onClick={() => void apiDeleteAiSchedule(x.id).then(() => setSchedules((c) => c.filter((y) => y.id !== x.id))).catch(fail)}>
                    {t("cal.cm.delete")}
                  </Btn>
                </span>
              </ListLine>
            ))}
          </ul>
          <div className="sx-tr">
            <input className="sx-in" value={sched.prompt} placeholder={t("aiSettings.schedule.placeholder")} aria-label={t("aiSettings.schedules")} onChange={(e) => setSched({ ...sched, prompt: e.target.value })} />
            <Seg value={sched.unit} label={t("aiSettings.schedule.repeat")} options={[["day", t("aiSettings.schedule.unit.day")], ["week", t("aiSettings.schedule.unit.week")]]} onChange={(unit) => setSched({ ...sched, unit })} />
            {sched.unit === "week"
              ? [0, 1, 2, 3, 4, 5, 6].map((d) => (
                  <Btn key={d} kind={sched.days.includes(d) ? "p" : "q"} aria-pressed={sched.days.includes(d)} onClick={() => setSched({ ...sched, days: sched.days.includes(d) ? sched.days.filter((x) => x !== d) : [...sched.days, d].sort() })}>
                    {weekdayName(d, locale, "short")}
                  </Btn>
                ))
              : null}
            <TimeInput value={sched.at} label={t("aiSettings.schedule.at")} onChange={(at) => setSched({ ...sched, at })} />
            <Btn disabled={!sched.prompt.trim() || (sched.unit === "week" && sched.days.length === 0)} onClick={() => void addSchedule()}>
              {t("calendars.add")}
            </Btn>
          </div>
        </Row>
        <Row id="history" title={t("aiSettings.retention")} desc={t("aiSettings.retentionHint")}>
          <span className="sx-tr">
            <Seg value={String(s.retentionDays)} options={keepOpts} label={t("aiSettings.retention")} onChange={(v) => void patch({ retentionDays: Number(v) as AiSettings["retentionDays"] })} />
            {wipe ? (
              <>
                <Btn onClick={() => setWipe(false)}>{t("settingsSheet.cancel")}</Btn>
                <Btn
                  kind="danger"
                  onClick={() => {
                    setWipe(false);
                    // 서버에 "모두 지우기"가 없어 대화를 하나씩 지운다.
                    void apiListAiConversations()
                      .then((list) => Promise.all(list.map((c) => apiDeleteAiConversation(c.id))))
                      .then(() => toast(t("settingsSheet.ai.wiped"), "success"))
                      .catch(fail);
                  }}
                >
                  {t("settingsSheet.ai.wipeGo")}
                </Btn>
              </>
            ) : (
              <Btn onClick={() => setWipe(true)}>{t("settingsSheet.ai.wipe")}</Btn>
            )}
          </span>
        </Row>
        <Row id="learning" title={t("aiSettings.learning")} desc={t("aiSettings.learningHint")}>
          <span className="sx-tr">
            <Toggle on={s.learningEnabled} label={t("aiSettings.learning")} onChange={(v) => void patch({ learningEnabled: v })} />
            {clear ? (
              <>
                <Btn onClick={() => setClear(false)}>{t("settingsSheet.cancel")}</Btn>
                <Btn kind="danger" onClick={() => { setClear(false); void apiClearAiLearning().then(loadUsage).catch(fail); }}>
                  {t("aiSettings.clearLearning")}
                </Btn>
              </>
            ) : (
              <Btn onClick={() => setClear(true)}>{t("aiSettings.clearLearning")}</Btn>
            )}
          </span>
          {learn ? (
            <p className="sx-note">
              {t("aiSettings.learningStatsHint", { shown: learn.shown, applied: learn.applied, dismissed: learn.dismissed, undone: learn.undone, done: learn.doneAfterApply })}
              {" · "}
              {t("aiSettings.learningRates", { accept: pct(learn.acceptRate), undo: pct(learn.undoRate), done: pct(learn.doneAfterApplyRate) })}
            </p>
          ) : null}
        </Row>
      </Card>
    </>
  );
}
