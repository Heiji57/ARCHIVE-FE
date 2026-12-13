import { useTranslation } from "@/shared/lib/i18n";
import { useRightPanel } from "@/widgets/app-shell";
import { useSuggestions } from "../model/useSuggestions";
import { SuggestionGroup } from "./SuggestionGroup";
import type { AiSuggestion } from "../model/demoSuggestions";
import "./ai-suggestions.css";

const KINDS: AiSuggestion["kind"][] = ["overdue", "free_slot", "commit_match"];

export function SuggestionsTab() {
  const { t } = useTranslation();
  const { open } = useRightPanel();
  const { items, applied, loading, error, apply, undo, dismiss } = useSuggestions(open);

  if (loading) return <p className="asg-empty">{t("common.loading")}</p>;
  if (items.length === 0) {
    return (
      <>
        <p className="asg-empty">{t("ai.sug.empty")}</p>
        {error ? <p className="asg-empty">{error}</p> : null}
      </>
    );
  }

  return (
    <div className="asg-root">
      <p className="asg-hint">{t("ai.sug.hint")}</p>
      {KINDS.map((kind) => {
        const group = items.filter((s) => s.kind === kind);
        return (
          <SuggestionGroup
            key={kind}
            kind={kind}
            items={group}
            applied={applied}
            onApply={apply}
            onUndo={undo}
            onDismiss={dismiss}
          />
        );
      })}
      {error ? <p className="asg-empty" role="alert">{error}</p> : null}
    </div>
  );
}
