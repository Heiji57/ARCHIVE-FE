import { useTranslation } from "@/shared/lib/i18n";

interface Props {
  /** 아직 옮기지 않은 놓친 할 일 수. */
  missedCount: number;
  /** "전부 오늘로"로 옮긴 수. 0이면 아직 누르지 않았다. */
  movedCount: number;
  busy: boolean;
  onMoveAll(): void;
  onUndoAll(): void;
}

/** 놓친 할 일을 한 번에 오늘로. 하나뿐이면 그 추천의 "오늘로" 버튼으로 충분해서 카드를 보이지 않는다. */
export function MoveAllCard({ missedCount, movedCount, busy, onMoveAll, onUndoAll }: Props) {
  const { t } = useTranslation();
  if (movedCount > 0) {
    return (
      <div className="asg-all" role="status">
        <p className="asg-all-title">{t("ai.sug.allMoved", { n: movedCount })}</p>
        <button type="button" className="asg-action-btn" disabled={busy} onClick={onUndoAll}>
          {t("common.undo")}
        </button>
      </div>
    );
  }
  if (missedCount < 2) return null;
  return (
    <div className="asg-all">
      <p className="asg-all-title">{t("ai.sug.missed", { n: missedCount })}</p>
      <p className="asg-item-reason">{t("ai.sug.missedNote")}</p>
      <button type="button" className="asg-action-btn asg-action-btn--main" disabled={busy} onClick={onMoveAll}>
        {t("ai.sug.allToday")}
      </button>
    </div>
  );
}
