import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Plus } from "lucide-react";
import {
  AI_CONVERSATION_DELETED_EVENT,
  AI_CONVERSATION_UPDATED_EVENT,
  emitAppEvent,
  onAppEvent,
} from "@/shared/lib/appEvents";
import { useTranslation } from "@/shared/lib/i18n";
import { PetPanel, turnState } from "@/widgets/pet";
import {
  ABORTED,
  ANSWER_MAX,
  InterviewTalk,
  BasicMarkdown,
  PlainText,
  ProposalCard,
  SENT_ELSEWHERE,
  groupExchanges,
  openInterview,
  settledIndex,
  useAct,
  useAiChat,
  useAiErrorText,
  useInterviewTalk,
} from "@/widgets/ai-workspace";
import { useShell } from "../model/shellSlots";

/** 패널이 본문을 덮는 폭(pet-panel.css 와 같은 값). */
const OVERLAY = "(max-width: 1100px)";

/** 실제 모드 빗금이: 한 대화를 이어 가며 옆자리 패널에 질문·진행·답·제안을 그린다. */
export function LivePet({ hidden }: { hidden: boolean }) {
  const { t } = useTranslation();
  const { route, navigate, petOpen, setPetOpen } = useShell();
  const chat = useAiChat(null, { listConversations: false });
  const [input, setInput] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const errors = useAiErrorText();
  const { messages, proposals, turns, busy } = chat;

  // 차례가 끝나면 같은 대화를 보는 AI 탭이 다시 읽도록 알린다("AI 탭에서 보기"로 진행 중에 옮긴 경우).
  const wasBusy = useRef(false);
  const { activeId, startNew, reload } = chat;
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

  // AI 탭에서 같은 대화를 이어 갔을 수 있다(질문에 답함 등) — 돌아오면 다시 읽어 같은 질문을 또 하지 않게.
  const wasHidden = useRef(hidden);
  useEffect(() => {
    if (wasHidden.current && !hidden) void reload();
    wasHidden.current = hidden;
  }, [hidden, reload]);

  const exchanges = useMemo(() => groupExchanges(messages, turns), [messages, turns]);
  const open = openInterview(exchanges, messages);
  const talk = useInterviewTalk(open, busy, chat.send);
  const answering = !!talk?.answering;
  const act = useAct();
  /** 사용자가 답하거나 정할 것이 남아 있다(회고 질문, 아직 고르지 않은 제안). */
  const waiting = !!talk?.current || proposals.some((p) => p.status === "pending" && p.kind !== null);

  const ask = () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setSendError(null);
    void chat.send(text).then((f) => {
      if (!f || f.code === ABORTED) return;
      if (f.code !== SENT_ELSEWHERE) setInput((cur) => cur || text); // 못 보낸 글은 돌려준다
      setSendError(f.code === SENT_ELSEWHERE ? t("ai.sentElsewhere") : errors.failure(f));
    });
  };

  const openInTab = () => {
    const id = chat.activeId;
    navigate("ai");
    if (!id) return;
    const url = new URL(window.location.href);
    url.searchParams.set("conversation", id);
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  };
  const showRetros = () => {
    navigate("retrospectives");
    if (window.matchMedia(OVERLAY).matches) setPetOpen(false); // 덮고 있으면 비켜 준다
  };

  // 진행 중 차례의 제안은 그 차례 아래에, 끝난 제안은 메시지 뒤에. 같은 id 는 한 번만.
  const liveIds = useMemo(() => new Set(turns.flatMap((tn) => tn.proposals.map((p) => p.id))), [turns]);
  const settled = proposals.filter((p) => !liveIds.has(p.id));
  const empty = messages.length === 0 && turns.length === 0 && !sendError && !chat.loadError;
  const settledAt = settledIndex(exchanges);
  const card = (p: (typeof proposals)[number]) => (
    <ProposalCard key={p.id} proposal={p} onChange={chat.replaceProposal} onStartNew={chat.startNew} onShowRetros={showRetros} />
  );

  const thread = empty ? null : (
    <>
      {settledAt < 0 && settled.length > 0 ? <article className="pet-t">{settled.map(card)}</article> : null}
      {exchanges.map((x, i) => (
        <article key={x.key} className="pet-t">
          {/* 질문에 보낸 답("답변을 보냈어요")은 위의 질문 대화에 이미 있다 */}
          {x.ask && !x.ask.retroInterview ? <PlainText text={x.ask.content} className="pet-q" /> : null}
          {x.answers.map((m) => (m.interview ? null : <BasicMarkdown key={m.id} text={m.content} className="pet-y" />))}
          {i === settledAt ? settled.map(card) : null}
          {x.turn ? (
            <>
              {!x.turn.text && !x.turn.interview && !x.turn.errorCode ? (
                <p className="pet-b pet-busy">{x.turn.steps[x.turn.steps.length - 1] ?? t("ai.thinking")}</p>
              ) : null}
              {x.turn.text && !x.turn.interview ? <BasicMarkdown text={x.turn.text} className="pet-y" /> : null}
              {x.turn.proposals.map(card)}
              {x.turn.errorCode ? (
                <p className="pet-err" role="alert">
                  {errors.code(x.turn.errorCode)}
                </p>
              ) : null}
            </>
          ) : null}
          {x.interviews.map((iv) => (
            <InterviewTalk key={iv.id} interview={iv} messages={messages} busy={busy} talk={talk} bubble="pet-q" />
          ))}
        </article>
      ))}
      {chat.loadError ? <p className="pet-err">{errors.code(chat.loadError)}</p> : null}
      {sendError ? (
        <p className="pet-err" role="alert">
          {sendError}
        </p>
      ) : null}
    </>
  );
  // 새 내용이 올 때만 맨 아래로 내린다 — 제안을 고르거나 펼칠 때는 움직이지 않게.
  const last = turns[turns.length - 1];
  const scrollKey = [
    messages.length,
    proposals.length,
    turns.length,
    last?.steps.length,
    last?.text.length,
    last?.proposals.length,
    last?.interview?.id,
    last?.errorCode,
    sendError,
    talk?.current?.id,
    talk?.error,
  ].join("|");

  const actions = (
    <>
      {!empty ? (
        <button
          type="button"
          className="pet-ib"
          onClick={() => {
            setSendError(null);
            chat.startNew();
          }}
          disabled={busy}
          title={t("ai.hatch.new")}
          aria-label={t("ai.hatch.new")}
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      ) : null}
      <button type="button" className="pet-ib" onClick={openInTab} disabled={busy && !chat.activeId} title={t("ai.hatch.openTab")} aria-label={t("ai.hatch.openTab")}>
        <Maximize2 size={18} aria-hidden="true" />
      </button>
    </>
  );

  return (
    <PetPanel
      open={petOpen}
      onOpenChange={setPetOpen}
      docked={route !== "retrospectives"}
      hidden={hidden}
      busy={busy}
      working={turns.some((x) => !x.errorCode)}
      failed={!!last?.errorCode}
      doing={turnState(last)}
      act={act}
      waiting={waiting}
      thread={thread}
      scrollKey={scrollKey}
      actions={actions}
      // 답과 다른 부탁은 글을 따로 둔다 — 오갈 때 섞이지 않게.
      value={talk && answering ? talk.text : input}
      onChange={talk && answering ? talk.setText : setInput}
      onSend={() => (talk && answering ? talk.answer(talk.text) : ask())}
      placeholder={t(answering ? "ai.talk.answer" : talk?.current ? "ai.talk.other" : empty ? "ai.hatch.placeholder" : "ai.thread.placeholder")}
      maxLength={answering ? ANSWER_MAX : undefined}
      inputExtra={
        talk?.current ? (
          <button type="button" className="pet-in-x" onClick={() => talk.setAnswering(!answering)}>
            {t(answering ? "ai.talk.toOther" : "ai.talk.toAnswer")}
          </button>
        ) : null
      }
    />
  );
}
