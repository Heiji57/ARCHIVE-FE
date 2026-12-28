import { useTranslation } from "@/shared/lib/i18n";
import { describeToolCalls, type ToolCallRow } from "../model/toolCalls";
import { PlainText } from "./PlainText";
import { useRetroLabel } from "./useRetroLabel";

/** AI 가 이 답을 만들며 확인하고 한 일. 접어 두고, 글은 텍스트 노드로만 넣는다(지시서 7.1). */
export function ToolCallList({ toolCalls }: { toolCalls: unknown[] }) {
  const { t } = useTranslation();
  const label = useRetroLabel({ yearIfNotThisYear: true });
  const rows = describeToolCalls(toolCalls);
  if (rows.length === 0) return null;

  const detail = (r: ToolCallRow) => {
    const parts: string[] = [];
    if (r.range) parts.push([...new Set(r.range)].map(label.day).join(" – "));
    if (r.summaryType) parts.push(t(`ai.tool.summaryType.${r.summaryType}`));
    if (r.date) {
      parts.push(r.retroType ? label.retro(r.date, r.retroType) : label.day(r.date));
    } else if (r.retroType) {
      parts.push(t(`ai.proposal.retroType.${r.retroType}`));
    }
    if (r.query) parts.push(`“${r.query}”`);
    if (r.count !== null) parts.push(t("ai.tool.count", { n: r.count }));
    return parts.join(" · ");
  };

  return (
    <details className="ai-toolcalls">
      <summary>{t("ai.toolCalls")}</summary>
      <ul>
        {rows.map((r, i) => (
          <li key={i}>
            <PlainText
              inline
              text={[t(r.tool ? `ai.tool.${r.tool}` : "ai.tool.other"), detail(r)].filter(Boolean).join(" · ")}
            />
            {r.failed ? <span className="ai-toolcalls-failed"> ({t("ai.tool.failed")})</span> : null}
          </li>
        ))}
      </ul>
    </details>
  );
}
