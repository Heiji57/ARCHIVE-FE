import type { AiProposal } from "@/entities/ai/model/types";
import { useTranslation, type TranslationKey } from "@/shared/lib/i18n";
import { strOf, summaryTexts } from "../../model/proposal";
import type { SummaryProgress } from "../../model/summaryProgress";
import { Fold } from "./parts";

const PROGRESS: Record<SummaryProgress, TranslationKey> = {
  making: "ai.summary.making",
  done: "ai.summary.done",
  failed: "ai.summary.failed",
  late: "ai.summary.late",
};

/** AI 요약 만들기: 확인 전에는 기간 안내·남은 횟수·지금 글, 적용한 뒤에는 진행. 제목(기간)은 카드가 그린다. */
export function SummaryBody({
  proposal,
  progress,
  onOpen,
}: {
  proposal: AiProposal;
  progress: SummaryProgress | null;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const { ongoing, remaining } = summaryTexts(proposal);
  const current = strOf(proposal.items[0]?.before, "content");
  if (proposal.status === "applied") {
    if (!progress) return null;
    return (
      <p className="pr-line" role="status">
        <span className={progress === "failed" ? "pr-err" : undefined}>{t(PROGRESS[progress])}</span>
        {progress === "done" ? (
          <button type="button" className="pr-link" onClick={onOpen}>
            {t("ai.summary.open")}
          </button>
        ) : null}
      </p>
    );
  }
  if (proposal.status !== "pending") return null;
  return (
    <>
      {ongoing ? <p className="pr-warn">{t("ai.summary.ongoing")}</p> : null}
      {current ? <Fold label={t("ai.summary.current")} text={current} /> : null}
      {remaining !== null ? <p className="pr-note">{t("ai.summary.remaining", { n: remaining })}</p> : null}
    </>
  );
}
