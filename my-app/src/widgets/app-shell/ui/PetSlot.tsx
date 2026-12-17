import { useEffect, useMemo, useRef, useState } from "react";
import { MessageSquarePlus, SquareArrowOutUpRight } from "lucide-react";
import { apiErrorMessageKey, apiGetAiSettings } from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import {
  AI_CONVERSATION_DELETED_EVENT,
  AI_CONVERSATION_UPDATED_EVENT,
  OPEN_CONVERSATION_EVENT,
  emitAppEvent,
  onAppEvent,
} from "@/shared/lib/appEvents";
import { useFeatureSource } from "@/shared/lib/serverFeatures";
import { usePetEnabled } from "@/widgets/settings-sheet";
import { PetPopover } from "@/widgets/pet";
import { ABORTED, PlainText, ProposalCard, SENT_ELSEWHERE, useAiChat, type SendFailure } from "@/widgets/ai-workspace";
import { useShell } from "../model/shellSlots";

/**
 * 빗금이(AI 펫) 자리. 셸이 늘 그린다.
 * - AI 가 없으면(`ai` 기능 꺼짐) 숨긴다. 설정 > AI 비서의 "빗금이 보이기"를 끄면 숨긴다.
 * - AI 탭에서는 화면 자체가 비서이므로 보이지 않게 한다(그리기는 계속해서 진행 중인 대화를 잃지 않음).
 * - 데모: 정해진 대본으로 대답한다. 실제 모드: 지금 화면에 머문 채 카드 안에서 서버 대화를 한다.
 *   대화는 서버에 저장되므로 AI 탭 대화 목록에도 생기고, "AI 탭에서 보기"로 이어 볼 수 있다.
 */
export function PetSlot() {
  const source = useFeatureSource("ai");
  const { route } = useShell();
  const [enabled, setEnabled] = usePetEnabled();

  // 실제 모드: 서버에 저장된 "빗금이 보이기"를 이 브라우저 값에 맞춘다(다른 기기에서 바꾼 것 반영).
  useEffect(() => {
    if (source !== "live") return;
    let alive = true;
    apiGetAiSettings()
      .then((s) => alive && setEnabled(s.petEnabled))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [source, setEnabled]);

  if (source === "off" || !enabled) return null;
  if (source === "live") return <LivePet hidden={route === "ai"} />;
  if (route === "ai") return null;
  return <PetPopover />;
}

/** 실제 모드 빗금이: 한 대화를 이어 가며 카드 안에 질문·진행·답·제안을 그린다. */
function LivePet({ hidden }: { hidden: boolean }) {
  const { t } = useTranslation();
  const { route, navigate } = useShell();
  const chat = useAiChat(null, { listConversations: false });
  const [sendError, setSendError] = useState<string | null>(null);
  const { messages, proposals, turns } = chat;
  const busy = turns.some((tn) => !tn.errorCode);

  // 차례가 끝나면 같은 대화를 보는 AI 탭이 다시 읽도록 알린다("AI 탭에서 보기"로 진행 중에 옮긴 경우).
  const wasBusy = useRef(false);
  const { activeId, startNew } = chat;
  useEffect(() => {
    if (wasBusy.current && !busy && activeId) emitAppEvent(AI_CONVERSATION_UPDATED_EVENT, activeId);
    wasBusy.current = busy;
  }, [busy, activeId]);
  // AI 탭에서 이 대화를 지우면 새 대화로 돌아간다(지운 대화로 보내다 실패하지 않게).
  useEffect(
    () =>
      onAppEvent(AI_CONVERSATION_DELETED_EVENT, (id) => {
        if (id === activeId) startNew();
      }),
    [activeId, startNew],
  );

  const failureText = (f: SendFailure) => {
    const key = apiErrorMessageKey(f.code);
    if (!key) return t("auth.error.network");
    return t(key, f.details ? { used: f.details.used, limit: f.details.limit } : { used: "?", limit: "?" });
  };

  const ask = (text: string) => {
    setSendError(null);
    void chat.send(text).then((f) => {
      if (!f || f.code === ABORTED) return;
      setSendError(f.code === SENT_ELSEWHERE ? t("ai.sentElsewhere") : failureText(f));
    });
  };

  const openInTab = () => {
    const id = chat.activeId;
    navigate("ai");
    if (!id) return;
    const url = new URL(window.location.href);
    url.searchParams.set("conversation", id);
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    if (route === "ai") window.dispatchEvent(new CustomEvent(OPEN_CONVERSATION_EVENT, { detail: id }));
  };

  // 진행 중 차례의 제안은 그 차례 아래에, 끝난 제안은 메시지 뒤에. 같은 id 는 한 번만.
  const liveIds = useMemo(() => new Set(turns.flatMap((tn) => tn.proposals.map((p) => p.id))), [turns]);
  const settled = proposals.filter((p) => !liveIds.has(p.id));

  const empty = messages.length === 0 && turns.length === 0 && !sendError && !chat.loadError;
  const errorText = (code: string) => {
    const key = apiErrorMessageKey(code);
    return key ? t(key, { used: "?", limit: "?" }) : t("error.INTERNAL_ERROR");
  };

  const thread = empty ? null : (
    <>
      {messages.map((m) => (
        <article key={m.id} className="pet-t">
          {m.role === "user" ? (
            <PlainText text={m.content} className="pet-q" />
          ) : (
            <PlainText text={m.content} className="pet-y" />
          )}
        </article>
      ))}
      {settled.map((p) => (
        <ProposalCard key={p.id} proposal={p} onChange={chat.replaceProposal} onStartNew={chat.startNew} />
      ))}
      {turns.map((tn) => (
        <article key={tn.userMessageId} className="pet-t">
          {!tn.text && !tn.errorCode ? (
            <p className="pet-b pet-busy">{tn.steps[tn.steps.length - 1] ?? t("ai.thinking")}</p>
          ) : null}
          {tn.text ? <PlainText text={tn.text} className="pet-y" /> : null}
          {tn.proposals.map((p) => (
            <ProposalCard key={p.id} proposal={p} onChange={chat.replaceProposal} onStartNew={chat.startNew} />
          ))}
          {tn.errorCode ? (
            <p className="pet-err" role="alert">
              {errorText(tn.errorCode)}
            </p>
          ) : null}
        </article>
      ))}
      {chat.loadError ? <p className="pet-err">{errorText(chat.loadError)}</p> : null}
      {sendError ? (
        <p className="pet-err" role="alert">
          {sendError}
        </p>
      ) : null}
    </>
  );

  const actions = (
    <>
      {chat.activeId ? (
        <button type="button" className="pet-tx pet-ic" onClick={openInTab} title={t("ai.hatch.openTab")} aria-label={t("ai.hatch.openTab")}>
          <SquareArrowOutUpRight size={14} aria-hidden="true" />
        </button>
      ) : null}
      {!empty ? (
        <button
          type="button"
          className="pet-tx pet-ic"
          onClick={() => {
            setSendError(null);
            chat.startNew();
          }}
          disabled={busy}
          title={t("ai.hatch.new")}
          aria-label={t("ai.hatch.new")}
        >
          <MessageSquarePlus size={14} aria-hidden="true" />
        </button>
      ) : null}
    </>
  );

  return <PetPopover onAsk={ask} busy={busy} thread={thread} actions={actions} hidden={hidden} />;
}
