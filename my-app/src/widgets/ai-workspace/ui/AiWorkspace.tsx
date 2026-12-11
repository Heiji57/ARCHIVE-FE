/**
 * AI 비서 화면 — 대화 목록 / 대화 / 오늘의 추천.
 * 서버 전용 기능 — mock/데모 모드에서는 안내만 보여 준다.
 *
 * 보안(지시서 7장):
 *  - 답·메시지·제안·toolCalls 는 PlainText(텍스트 노드)로만 그린다 — 이미지·HTML·링크 미리보기 없음.
 *  - "새 대화 시작" 버튼을 머리글에 늘 크게 둔다(외부 데이터를 읽은 대화는 할 수 있는 범위가 좁다).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { MessageSquarePlus, Send, Trash2 } from "lucide-react";
import { useServerFeature } from "@/app/providers/useServerFeature";
import type { AiUsage } from "@/entities/ai/model/types";
import { apiErrorMessageKey, apiGetAiUsage } from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import { ServerOnlyNotice } from "@/shared/ui";
import { OPEN_CONVERSATION_EVENT, onAppEvent } from "@/shared/lib/appEvents";
import { ABORTED, SENT_ELSEWHERE, useAiChat, type SendFailure } from "../model/useAiChat";
import { PlainText, ToolCallsText } from "./PlainText";
import { ProposalCard } from "./ProposalCard";
import { SuggestionsPanel } from "./SuggestionsPanel";

/** 알림 링크({kind:"ai_conversation", id})로 들어오면 ?conversation=<id> 로 그 대화를 연다. */
function conversationIdFromUrl(): string | null {
  try {
    return new URLSearchParams(window.location.search).get("conversation");
  } catch {
    return null;
  }
}

export function AiWorkspace() {
  const enabled = useServerFeature();
  const { t } = useTranslation();
  if (!enabled) {
    return (
      <div className="page ai-page">
        <ServerOnlyNotice message={t("integration.serverOnly")} />
      </div>
    );
  }
  return <AiWorkspaceInner />;
}

function AiWorkspaceInner() {
  const { t } = useTranslation();
  const [initialId] = useState(conversationIdFromUrl);
  const chat = useAiChat(initialId);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { turns, messages, proposals, select } = chat;

  // 이미 AI 화면에 있을 때 알림 링크로 다른 대화를 여는 경우.
  useEffect(() => onAppEvent(OPEN_CONVERSATION_EVENT, select), [select]);

  useEffect(() => {
    apiGetAiUsage()
      .then(setUsage)
      .catch(() => setUsage(null));
  }, [messages.length]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, turns]);

  // 진행 중 차례의 제안은 차례 아래에, 끝난 제안은 목록으로. 같은 id 는 한 번만.
  const liveIds = useMemo(
    () => new Set(turns.flatMap((tn) => tn.proposals.map((p) => p.id))),
    [turns],
  );
  const settledProposals = proposals.filter((p) => !liveIds.has(p.id));
  const anyTainted = [...proposals, ...turns.flatMap((tn) => tn.proposals)].some(
    (p) => p.provenance.tainted,
  );

  const failureText = (f: SendFailure) => {
    const key = apiErrorMessageKey(f.code);
    if (!key) return t("auth.error.network");
    return t(key, f.details ? { used: f.details.used, limit: f.details.limit } : { used: "?", limit: "?" });
  };

  const submit = async () => {
    const text = draft.trim();
    if (!text) return;
    setSendError(null);
    setDraft("");
    const failure = await chat.send(text);
    if (!failure) return;
    if (failure.code === SENT_ELSEWHERE) {
      // 메시지는 원래 대화로 이미 갔다 — 입력은 되돌리지 않고 안내만.
      setSendError(t("ai.sentElsewhere"));
      return;
    }
    // 보내기 전 중단(대화 전환 등)이면 오류 없이, 실패면 안내와 함께 입력 글을 되돌린다.
    // 단, 그사이 새로 쓴 글은 덮지 않는다.
    if (failure.code !== ABORTED) setSendError(failureText(failure));
    setDraft((cur) => (cur ? cur : text));
  };

  return (
    <div className="page ai-page">
      <aside className="ai-conversations" aria-label={t("ai.conversations")}>
        <button type="button" className="btn btn-primary ai-new-btn" onClick={chat.startNew}>
          <MessageSquarePlus size={16} aria-hidden="true" /> {t("ai.newConversation")}
        </button>
        {chat.conversations === null ? <p className="manage-meta">{t("common.loading")}</p> : null}
        <ul className="ai-conversation-list">
          {(chat.conversations ?? []).map((c) => (
            <li key={c.id} data-active={c.id === chat.activeId || undefined}>
              <button type="button" className="ai-conversation-item" onClick={() => chat.select(c.id)}>
                <PlainText text={c.title || t("ai.untitled")} />
              </button>
              <button
                type="button"
                className="btn-icon"
                aria-label={t("common.delete")}
                onClick={() => void chat.remove(c.id)}
              >
                <Trash2 size={12} />
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="ai-chat" aria-label={t("ai.title")}>
        <header className="ai-chat-head">
          <h2 className="settings-section-label">{t("ai.title")}</h2>
          {usage ? (
            <span className="manage-meta">
              {t("ai.usage", { used: usage.day.used, limit: usage.day.limit })}
            </span>
          ) : null}
          <button type="button" className="btn btn-primary" onClick={chat.startNew}>
            <MessageSquarePlus size={14} aria-hidden="true" /> {t("ai.newConversation")}
          </button>
        </header>

        {anyTainted ? (
          <div className="ai-scope-hint" role="note">
            <span>{t("ai.scopeHint")}</span>
            <button type="button" className="btn btn-utility" onClick={chat.startNew}>
              {t("ai.newConversation")}
            </button>
          </div>
        ) : null}

        <div className="ai-messages">
          {!chat.activeId && messages.length === 0 ? (
            <p className="manage-meta">{t("ai.empty")}</p>
          ) : null}
          {chat.loadError ? (
            <p className="profile-error">
              {(() => {
                const key = apiErrorMessageKey(chat.loadError);
                return key ? t(key) : t("auth.error.network");
              })()}
            </p>
          ) : null}
          {messages.map((m) => (
            <div key={m.id} className="ai-message" data-role={m.role}>
              <PlainText text={m.content} />
              <ToolCallsText toolCalls={m.toolCalls} label={t("ai.toolCalls")} />
            </div>
          ))}
          {settledProposals.map((p) => (
            <ProposalCard
              key={p.id}
              proposal={p}
              onChange={chat.replaceProposal}
              onStartNew={chat.startNew}
            />
          ))}
          {turns.map((tn) => (
            <div key={tn.userMessageId} className="ai-message" data-role="assistant" aria-live="polite">
              {tn.steps.length > 0 && !tn.text ? (
                <p className="manage-meta">{tn.steps[tn.steps.length - 1]}</p>
              ) : null}
              {tn.text ? <PlainText text={tn.text} /> : null}
              {!tn.text && tn.steps.length === 0 && !tn.errorCode ? (
                <p className="manage-meta">{t("ai.thinking")}</p>
              ) : null}
              {tn.proposals.map((p) => (
                <ProposalCard
                  key={p.id}
                  proposal={p}
                  onChange={chat.replaceProposal}
                  onStartNew={chat.startNew}
                />
              ))}
              {tn.errorCode ? (
                <p className="profile-error" role="alert">
                  {(() => {
                    const key = apiErrorMessageKey(tn.errorCode);
                    return key ? t(key, { used: "?", limit: "?" }) : t("error.INTERNAL_ERROR");
                  })()}
                </p>
              ) : null}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <form
          className="ai-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <textarea
            className="archive-input ai-composer-input"
            rows={2}
            maxLength={4000}
            placeholder={t("ai.placeholder")}
            aria-label={t("ai.placeholder")}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
            }}
          />
          <button type="submit" className="btn btn-primary" disabled={!draft.trim()} aria-label={t("ai.send")}>
            <Send size={14} aria-hidden="true" />
          </button>
        </form>
        {sendError ? (
          <p className="profile-error" role="alert">
            {sendError}
          </p>
        ) : null}
      </section>

      <aside className="ai-side">
        <SuggestionsPanel />
      </aside>
    </div>
  );
}
