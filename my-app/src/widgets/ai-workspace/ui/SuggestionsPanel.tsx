/**
 * 오늘의 AI 추천 (지시서 4장).
 *  - actions[] 는 학습으로 순서가 바뀔 수 있다 — 버튼은 서버 순서대로 그리되 적용은 code 로 한다.
 *  - learned=true 면 "내 패턴을 반영했어요".
 *  - 되돌리기 409 AI_SUGGESTION_STALE → "이미 바뀐 할 일이라 되돌리지 않았어요"(추천은 applied 로 남음).
 *  - 넘기기 사유(not_now / not_needed / wrong_time) 선택 가능.
 */
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { useTodayKey } from "@/app/providers/useToday";
import type { AiDismissReason, AiSuggestion } from "@/entities/ai/model/types";
import {
  apiApplyAiSuggestion,
  apiDismissAiSuggestion,
  apiErrorMessageKey,
  apiListAiSuggestions,
  apiUndoAiSuggestion,
  isApiError,
} from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import { PlainText } from "./PlainText";

const DISMISS_REASONS: AiDismissReason[] = ["not_now", "not_needed", "wrong_time"];

function SuggestionRow({
  suggestion,
  onChange,
}: {
  suggestion: AiSuggestion;
  onChange: (next: AiSuggestion) => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [dismissOpen, setDismissOpen] = useState(false);

  const { refreshTodos } = useArchiveApp();
  // 적용·되돌리기 뒤 그 할 일이 있던/옮겨 간 날짜를 다시 읽어 보드·캘린더 상태를 맞춘다.
  const dateKeys = suggestion.actions.flatMap((a) => {
    const d = a.patch["date_key"];
    return typeof d === "string" ? [d] : [];
  });
  const run = async (fn: () => Promise<AiSuggestion>, touchesTodo = true) => {
    setBusy(true);
    setMessage(null);
    try {
      onChange(await fn());
      if (touchesTodo) void refreshTodos({ dateKeys, todoIds: [suggestion.todoId] });
    } catch (e) {
      const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
      setMessage(key ? t(key) : t("auth.error.network"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="ai-suggestion" data-status={suggestion.status}>
      <PlainText text={suggestion.title} className="ai-suggestion-title" />
      <PlainText text={suggestion.reason} className="manage-meta" />
      {suggestion.learned ? <span className="manage-badge">{t("ai.suggestion.learned")}</span> : null}
      {suggestion.status === "shown" ? (
        <div className="manage-row">
          {suggestion.actions.map((a) => (
            <button
              key={a.code}
              type="button"
              className="btn btn-utility"
              disabled={busy}
              onClick={() =>
                void run(async () => (await apiApplyAiSuggestion(suggestion.id, a.code)).suggestion)
              }
            >
              {a.label}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-utility"
            disabled={busy}
            aria-expanded={dismissOpen}
            onClick={() => setDismissOpen((o) => !o)}
          >
            {t("ai.suggestion.dismiss")}
          </button>
        </div>
      ) : null}
      {dismissOpen && suggestion.status === "shown" ? (
        <div className="manage-row">
          {DISMISS_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              className="btn btn-utility"
              disabled={busy}
              onClick={() => void run(() => apiDismissAiSuggestion(suggestion.id, r), false)}
            >
              {t(`ai.suggestion.reason.${r}`)}
            </button>
          ))}
        </div>
      ) : null}
      {suggestion.status === "applied" ? (
        <div className="manage-row">
          <span className="manage-meta">{t("ai.suggestion.applied")}</span>
          <button
            type="button"
            className="btn btn-utility"
            disabled={busy}
            onClick={() => void run(() => apiUndoAiSuggestion(suggestion.id))}
          >
            {t("common.undo")}
          </button>
        </div>
      ) : null}
      {message ? (
        <p className="profile-error" role="alert">
          {message}
        </p>
      ) : null}
    </li>
  );
}

export function SuggestionsPanel() {
  const { t } = useTranslation();
  const todayKey = useTodayKey();
  const [items, setItems] = useState<AiSuggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    apiListAiSuggestions(todayKey)
      .then(setItems)
      .catch((e) => {
        setItems([]);
        const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
        setError(key ? t(key) : t("auth.error.network"));
      });
  }, [todayKey, t]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = (items ?? []).filter((s) => s.status !== "dismissed");

  return (
    <section className="ai-side-section" aria-label={t("ai.suggestion.title")}>
      <h3 className="ai-side-title">
        <Sparkles size={14} aria-hidden="true" /> {t("ai.suggestion.title")}
      </h3>
      {items === null ? <p className="manage-meta">{t("common.loading")}</p> : null}
      {items !== null && visible.length === 0 ? (
        <p className="manage-meta">{t("ai.suggestion.empty")}</p>
      ) : null}
      <ul className="ai-suggestions">
        {visible.map((s) => (
          <SuggestionRow
            key={s.id}
            suggestion={s}
            onChange={(next) =>
              setItems((cur) => (cur ?? []).map((x) => (x.id === next.id ? next : x)))
            }
          />
        ))}
      </ul>
      {error ? <p className="profile-error">{error}</p> : null}
    </section>
  );
}
