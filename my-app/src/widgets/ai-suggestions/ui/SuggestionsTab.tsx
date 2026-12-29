import { useTranslation } from "@/shared/lib/i18n";
import { useRightPanel } from "@/widgets/app-shell";
import { SUGGESTION_GROUPS } from "../model/suggestionView";
import { useSuggestions } from "../model/useSuggestions";
import { MoveAllCard } from "./MoveAllCard";
import { SuggestionGroup } from "./SuggestionGroup";
import "./ai-suggestions.css";

export function SuggestionsTab() {
  const { t } = useTranslation();
  const { open } = useRightPanel();
  const s = useSuggestions(open);

  if (s.loading) return <p className="asg-empty">{t("common.loading")}</p>;
  if (s.items.length === 0) {
    return (
      <>
        <p className="asg-empty">{t("ai.sug.empty")}</p>
        {s.error ? <p className="asg-empty">{s.error}</p> : null}
      </>
    );
  }

  return (
    <div className="asg-root">
      <p className="asg-hint">{t("ai.sug.hint")}</p>
      {SUGGESTION_GROUPS.map((g) => (
        <SuggestionGroup
          key={g.id}
          group={g.id}
          items={s.items.filter((x) => (g.kinds as readonly string[]).includes(x.kind))}
          applied={s.applied}
          busy={s.busy}
          onApply={s.apply}
          onUndo={s.undo}
          onDismiss={s.dismiss}
        >
          {g.id === "missed" ? (
            <MoveAllCard
              missedCount={s.missedCount}
              movedCount={s.movedCount}
              busy={s.busy}
              onMoveAll={s.moveAll}
              onUndoAll={s.undoAll}
            />
          ) : null}
        </SuggestionGroup>
      ))}
      {s.error ? <p className="asg-empty" role="alert">{s.error}</p> : null}
    </div>
  );
}
