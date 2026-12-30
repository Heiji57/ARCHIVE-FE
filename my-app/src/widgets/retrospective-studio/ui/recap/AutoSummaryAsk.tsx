import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useTranslation } from "@/shared/lib/i18n";
import { useRetroStudio } from "../../model/retroStudio";

/** 자동 정리가 셋 다 꺼져 있는 사람에게 한 번만 묻는 줄. 어느 쪽을 골라도 다시 묻지 않는다. */
export function AutoSummaryAsk() {
  const { t } = useTranslation();
  const s = useRetroStudio();
  const { state, settingsReady, patchSettings, setAutoSummary } = useArchiveApp();
  const { autoSummary: a, uiPreferences: ui } = state.settings;
  if (!settingsReady || ui.autoSummaryAsked || a.weekly || a.monthly || a.yearly) return null;
  const answer = (on: boolean) => {
    patchSettings({ uiPreferences: { ...ui, autoSummaryAsked: true } });
    if (!on) return;
    setAutoSummary({ weekly: true, monthly: true, yearly: true });
    s.toast(t("retro.rc.askDone"));
  };
  return (
    <section className="rv-ask" aria-label={t("retro.rc.askTitle")}>
      <div>
        <b>{t("retro.rc.askTitle")}</b>
        <p>{t("retro.rc.askDesc")}</p>
      </div>
      <button type="button" className="rv-bt" onClick={() => answer(false)}>
        {t("retro.rc.askNo")}
      </button>
      <button type="button" className="rv-bt p" onClick={() => answer(true)}>
        {t("retro.rc.askYes")}
      </button>
    </section>
  );
}
