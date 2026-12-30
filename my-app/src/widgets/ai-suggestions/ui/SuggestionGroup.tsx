import type { ReactNode } from "react";
import { useTranslation } from "@/shared/lib/i18n";
import type { AiSuggestion } from "../model/demoSuggestions";
import type { SuggestionGroupId } from "../model/suggestionView";

interface Props {
  group: SuggestionGroupId;
  items: AiSuggestion[];
  applied: Set<string>;
  busy: boolean;
  onApply(id: string, actionCode: string): void;
  onUndo?(id: string): void;
  onDismiss(id: string): void;
  /** 목록 위에 놓을 것(전부 오늘로). */
  children?: ReactNode;
}

const GROUP_LABEL_KEY = {
  missed: "ai.sug.kindOverdue",
  time: "ai.sug.kindTime",
  commit: "ai.sug.kindCommitMatch",
} as const;

export function SuggestionGroup({ group, items, applied, busy, onApply, onUndo, onDismiss, children }: Props) {
  const { t } = useTranslation();
  if (items.length === 0) return null;

  return (
    <section className="asg-group">
      <h3 className="asg-group-label">{t(GROUP_LABEL_KEY[group])}</h3>
      {children}
      <ul className="asg-list">
        {items.map((s) => {
          const isApplied = applied.has(s.id);
          return (
            <li key={s.id} className={`asg-item${isApplied ? " asg-item--applied" : ""}`}>
              <div className="asg-item-title">{s.title}</div>
              <div className="asg-item-reason">{s.reason}</div>
              {s.learned ? <div className="asg-item-reason">{t("ai.suggestion.learned")}</div> : null}
              {!isApplied && (
                <div className="asg-item-actions">
                  {s.actions.map((a) => (
                    <button
                      key={a.code}
                      type="button"
                      className="asg-action-btn"
                      disabled={busy}
                      onClick={() => onApply(s.id, a.code)}
                    >
                      {a.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="asg-dismiss-btn"
                    disabled={busy}
                    aria-label={t("ai.sug.dismiss")}
                    onClick={() => onDismiss(s.id)}
                  >
                    ×
                  </button>
                </div>
              )}
              {isApplied && (
                <div className="asg-applied-label">
                  {t("ai.sug.applied")}
                  {onUndo ? (
                    <button type="button" className="asg-action-btn" disabled={busy} onClick={() => onUndo(s.id)}>
                      {t("common.undo")}
                    </button>
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
