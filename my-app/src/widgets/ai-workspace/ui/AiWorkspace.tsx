/**
 * AI 비서 화면(실제 모드) — 시안 `prototypes/linear-shell/d-ai.html`(g1, 결과 2, 배경 10) 모양.
 *  - 왼쪽 사이드바: "AI 비서 · 새 대화" + "지난 대화" 목록(지우기).
 *  - 빈 화면: 인사 두 줄 + 가운데 한 줄 입력창 + 제안 칩. 배경은 땅 너머로 번지는 빛(AiHorizon), 대화 중에는 없음.
 *  - 대화: 부탁, 진행 막대와 단계 문구, 답 또는 하나씩 묻는 회고 질문(InterviewTalk), 제안 카드. 아래 고정 입력창에서 질문에도 답한다.
 * 서버 전용 기능 — 데모는 AiHome(대본)이 그린다.
 *
 * 보안(지시서 7장):
 *  - 답·제안 본문은 BasicMarkdown(기본 서식만), 도구 기록을 포함한 나머지는 PlainText — 이미지·HTML·링크 미리보기 없음.
 *  - 외부 데이터를 읽은 대화는 범위가 좁다는 안내와 "새 대화" 버튼을 대화 위에 둔다.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode, type RefObject } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import type { AiUsage } from "@/entities/ai/model/types";
import { apiGetAiUsage } from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import {
  AI_CONVERSATION_DELETED_EVENT,
  AI_CONVERSATION_UPDATED_EVENT,
  OPEN_CONVERSATION_EVENT,
  emitAppEvent,
  onAppEvent,
} from "@/shared/lib/appEvents";
import { groupExchanges, openInterview, settledIndex, type Exchange } from "../model/exchanges";
import { ABORTED, SENT_ELSEWHERE, useAiChat, type AiTurn } from "../model/useAiChat";
import { ANSWER_MAX } from "../model/interview";
import { useAiErrorText } from "../model/useAiErrorText";
import { useInterviewTalk } from "../model/useInterviewTalk";
import { AiHorizon } from "./AiHorizon";
import { InterviewTalk } from "./InterviewTalk";
import { BasicMarkdown } from "./BasicMarkdown";
import { PlainText } from "./PlainText";
import { ProposalCard } from "./ProposalCard";
import { ToolCallList } from "./ToolCallList";
// 시안 결과 화면의 공통 모양(ag-·ap-: 인사, 칩, 스레드, 결과 표, 진행 막대)은 데모(AiHome)와 같은 CSS 를 쓴다.
import { Pet, turnState, useSteadyState } from "@/widgets/pet";
import "@/widgets/ai-assistant/ui/ai-assistant.css";
import "./ai-workspace.css";

/** 알림 링크({kind:"ai_conversation", id})·빗금이 "AI 탭에서 보기"로 들어오면 ?conversation=<id> 로 그 대화를 연다. */
function conversationIdFromUrl(): string | null {
  try {
    return new URLSearchParams(window.location.search).get("conversation");
  } catch {
    return null;
  }
}

const SUGGESTIONS = [
  { key: "todo", labelKey: "ai.home.sug.todo", ask: "내일 오전 10시에 스프린트 회의, 오후 2시에 디자인 리뷰 1시간 추가해줘" },
  { key: "retro", labelKey: "ai.home.sug.retro", ask: "오늘 회고 써줘" },
  { key: "move", labelKey: "ai.home.sug.move", ask: "오늘 못 끝낸 일 내일로 옮겨줘" },
] as const;

/** 진행 막대(시안 aiv ap2): 지나간 단계는 옅게, 지금 단계는 밝게. 서버가 단계 수를 미리 주지 않으므로 받은 만큼 + 1칸. */
function LiveProgress({ turn, label }: { turn: AiTurn; label: string }) {
  const { steps } = turn;
  const n = Math.max(3, steps.length + 1);
  const doing = useSteadyState(turnState(turn));
  return (
    <div className="ap2-run" aria-live="polite">
      <Pet size={40} state={doing} aria-hidden />
      <div className="ap-seg" style={{ "--n": n } as React.CSSProperties}>
        {Array.from({ length: n }, (_, j) => (
          <i key={j} className={j < steps.length ? "ok" : j === steps.length ? "on" : ""} />
        ))}
      </div>
      <span>{steps[steps.length - 1] ?? label}</span>
    </div>
  );
}

/** 입력창: 한 줄로 시작해 쓰는 만큼 늘어나는 글 칸 + 보내기 아이콘. */
function Composer({
  value,
  onChange,
  onSend,
  busy,
  placeholder,
  maxLength = 4000,
  extra,
  inputRef,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  busy: boolean;
  placeholder: string;
  maxLength?: number;
  /** 보내기 왼쪽 버튼(답 적기와 다른 부탁을 오간다). */
  extra?: ReactNode;
  inputRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const { t } = useTranslation();
  useEffect(() => {
    const ta = inputRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(260, ta.scrollHeight)}px`;
  }, [value, inputRef]);
  return (
    <form
      className="aw-cmp"
      onSubmit={(e) => {
        e.preventDefault();
        onSend();
      }}
    >
      <textarea
        ref={inputRef}
        rows={1}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            onSend();
          }
        }}
      />
      {extra}
      <button type="submit" className="aw-go" disabled={busy || !value.trim()} aria-label={t("ai.send")}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 19V5M6 11l6-6 6 6" />
        </svg>
      </button>
    </form>
  );
}

/** 셸 틀(사이드바 가운데, 상단 도구 막대, 본문). 페이지가 ShellPage 를 넘긴다(app-shell ↔ ai-workspace 순환 import 방지). */
export type AiWorkspaceFrame = ComponentType<{ sidebar?: ReactNode; toolbar?: ReactNode; children?: ReactNode }>;

/** 실제 모드의 AI 비서 화면(AiPage 가 데모가 아닐 때만 그린다). 대화 목록은 셸 사이드바에 그린다. */
export function AiWorkspace({ frame: Frame, onShowRetros }: { frame: AiWorkspaceFrame; onShowRetros: () => void }) {
  const { t } = useTranslation();
  const errors = useAiErrorText();
  const { state } = useArchiveApp();
  const [initialId] = useState(conversationIdFromUrl);
  const chat = useAiChat(initialId);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const { turns, messages, proposals, select, busy } = chat;

  // 이미 AI 화면에 있을 때 알림 링크로 다른 대화를 여는 경우.
  useEffect(() => onAppEvent(OPEN_CONVERSATION_EVENT, select), [select]);
  // 빗금이가 같은 대화로 일하다 끝나면(AI 탭에서 이어 보는 중) 다시 읽는다.
  const { activeId, reload } = chat;
  useEffect(
    () =>
      onAppEvent(AI_CONVERSATION_UPDATED_EVENT, (id) => {
        if (id === activeId) void reload();
      }),
    [activeId, reload],
  );

  useEffect(() => {
    apiGetAiUsage()
      .then(setUsage)
      .catch(() => setUsage(null));
  }, [messages.length]);

  const exchanges = useMemo(() => groupExchanges(messages, turns), [messages, turns]);
  const talk = useInterviewTalk(openInterview(exchanges, messages), busy, chat.send);
  const answering = !!talk?.answering;

  // 새 차례·진행·질문이 오면 스레드 맨 아래로.
  const asking = talk?.current?.id;
  const talkError = talk?.error;
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    // 누른 버튼(보기, 건너뛰기)이 사라져 갈 곳을 잃은 키보드는 입력칸으로. 손가락으로 쓰는 기기는 자판이 올라오므로 두지 않는다.
    if (asking && document.activeElement === document.body && window.matchMedia("(hover: hover)").matches)
      inputRef.current?.focus({ preventScroll: true });
  }, [messages.length, turns, proposals.length, asking, talkError]);

  const startNew = () => {
    setSendError(null);
    chat.startNew();
  };

  // 진행 중 차례의 제안은 그 차례 아래에, 끝난 제안은 지난 대화 뒤에. 같은 id 는 한 번만.
  const liveIds = useMemo(() => new Set(turns.flatMap((tn) => tn.proposals.map((p) => p.id))), [turns]);
  const settled = proposals.filter((p) => !liveIds.has(p.id));
  const narrowed = [...proposals, ...turns.flatMap((tn) => tn.proposals)].some((p) => p.provenance.confirmRequired);
  const settledAt = settledIndex(exchanges);
  const card = (p: (typeof proposals)[number]) => (
    <ProposalCard
      key={p.id}
      variant="table"
      proposal={p}
      onChange={chat.replaceProposal}
      onStartNew={startNew}
      onShowRetros={onShowRetros}
    />
  );
  const settledCards = settled.map(card);
  const submit = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      // 답을 만드는 중에는 보내지 않는다(Enter 포함) — 같은 대화에 차례가 겹치지 않게.
      if (!text || busy) return;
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
      if (failure.code !== ABORTED) setSendError(errors.failure(failure));
      setDraft((cur) => (cur ? cur : text));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- errors 는 t 에만 의존
    [chat.send, t, busy],
  );

  const name = state.currentUser?.displayName || state.currentUser?.email?.split("@")[0] || "";
  const hasThread = !!chat.activeId || messages.length > 0 || turns.length > 0;

  const liveTurn = (tn: AiTurn) => (
    <>
      {/* 차례는 끝나면 목록에서 빠지므로, 오류가 없으면 아직 일하는 중 — 답 글이 오기 시작해도 진행 막대는 남긴다. */}
      {!tn.errorCode ? <LiveProgress turn={tn} label={t("ai.thinking")} /> : null}
      {!tn.text && !tn.interview && !tn.errorCode ? (
        <div className="ap-sk" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      ) : null}
      {/* 질문은 글로도 오지만 질문 대화가 대신한다. */}
      {tn.text && !tn.interview ? <BasicMarkdown text={tn.text} className="ap-say" /> : null}
      {tn.proposals.map(card)}
      {tn.errorCode ? (
        <p className="aw-err" role="alert">
          {errors.code(tn.errorCode)}
        </p>
      ) : null}
    </>
  );

  const sidebar = (
    <>
      <section className="rv-side" aria-label={t("ai.side.section")}>
        <h2>{t("ai.side.section")}</h2>
        <button type="button" className="rv-ch" onClick={startNew}>
          <Plus size={14} aria-hidden="true" />
          {t("ai.hatch.new")}
        </button>
      </section>
      <section className="rv-side aw-hist" aria-label={t("ai.side.history")}>
        <h2>{t("ai.side.history")}</h2>
        {chat.conversations === null ? <p className="aw-side-meta">{t("common.loading")}</p> : null}
        {chat.conversations?.length === 0 ? <p className="aw-side-meta">{t("ai.side.empty")}</p> : null}
        {(chat.conversations ?? []).map((c) => (
          <div key={c.id} className="aw-hist-row">
            <button type="button" className="rv-ch" aria-pressed={c.id === chat.activeId} onClick={() => chat.select(c.id)}>
              <span className="nm">{c.title || t("ai.untitled")}</span>
            </button>
            <button
              type="button"
              className="aw-hist-del"
              aria-label={`${c.title || t("ai.untitled")} ${t("common.delete")}`}
              title={t("common.delete")}
              onClick={() =>
                void chat.remove(c.id).then(() => emitAppEvent(AI_CONVERSATION_DELETED_EVENT, c.id))
              }
            >
              <Trash2 size={12} aria-hidden="true" />
            </button>
          </div>
        ))}
      </section>
    </>
  );

  const toolbar = (
    <>
      <h1 className="sh-title">{t("shell.tab.ai")}</h1>
      {usage ? <span className="aw-usage">{t("ai.usage", { used: usage.day.used, limit: usage.day.limit })}</span> : null}
    </>
  );

  return (
    <Frame sidebar={sidebar} toolbar={toolbar}>
      <div className={`ag-page aw-page ${hasThread ? "talk" : "land"}`}>
        {hasThread ? null : <AiHorizon />}
        {!hasThread ? (
          <div className="ag-home">
            <div className="ag-home-in">
              <h1 className="aw-hi">
                {name ? (
                  <>
                    <span className="aw-nm">{t("ai.home.hello", { name })}</span>
                    <br />
                  </>
                ) : null}
                {t("ai.home.greeting")}
              </h1>
              <Composer
                inputRef={inputRef}
                value={draft}
                onChange={setDraft}
                onSend={() => void submit(draft)}
                busy={busy}
                placeholder={t("ai.home.placeholder")}
              />
              {sendError ? (
                <p className="aw-err" role="alert">
                  {sendError}
                </p>
              ) : null}
              <div className="ag-sug">
                {SUGGESTIONS.map((s) => (
                  <button key={s.key} type="button" disabled={busy} onClick={() => void submit(s.ask)}>
                    {t(s.labelKey)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div ref={threadRef} className="ag-th">
              <div className="ag-th-in">
                {narrowed ? (
                  <div className="aw-scope" role="note">
                    <span>{t("ai.scopeHint")}</span>
                    <button type="button" className="ap-b" onClick={startNew}>
                      {t("ai.newConversation")}
                    </button>
                  </div>
                ) : null}
                {chat.loadError ? <p className="aw-err">{errors.code(chat.loadError)}</p> : null}
                {settledAt < 0 ? settledCards : null}
                {exchanges.map((x: Exchange, i) => (
                  <article key={x.key} className="ag-turn">
                    {/* 질문에 보낸 답("답변을 보냈어요")은 위의 질문 대화에 이미 있다. 내 부탁은 오른쪽 말풍선(시안 d-ai.html .ax-u). 진행 중임은 아래 진행 막대가 보여 준다. */}
                    {x.ask && !x.ask.retroInterview ? <PlainText text={x.ask.content} className="ag-you" /> : null}
                    {x.answers.map((m) =>
                      m.interview && m.toolCalls.length === 0 ? null : (
                        <div key={m.id} className="aw-ans">
                          {m.interview ? null : <BasicMarkdown text={m.content} className="ap-say" />}
                          <ToolCallList toolCalls={m.toolCalls} />
                        </div>
                      ),
                    )}
                    {i === settledAt ? settledCards : null}
                    {x.turn ? liveTurn(x.turn) : null}
                    {x.interviews.map((iv) => (
                      <InterviewTalk key={iv.id} interview={iv} messages={messages} busy={busy} talk={talk} bubble="ag-you" />
                    ))}
                  </article>
                ))}
              </div>
            </div>
            <div className="ag-dock">
              {sendError ? (
                <p className="aw-err" role="alert">
                  {sendError}
                </p>
              ) : null}
              <Composer
                inputRef={inputRef}
                // 답과 다른 부탁은 글을 따로 둔다 — 오갈 때 섞이지 않게.
                value={talk && answering ? talk.text : draft}
                onChange={talk && answering ? talk.setText : setDraft}
                onSend={() => (talk && answering ? talk.answer(talk.text) : void submit(draft))}
                busy={busy}
                placeholder={t(answering ? "ai.talk.answer" : talk?.current ? "ai.talk.other" : "ai.thread.placeholder")}
                maxLength={answering ? ANSWER_MAX : undefined}
                extra={
                  talk?.current ? (
                    <button type="button" className="aw-cmp-x" onClick={() => talk.setAnswering(!answering)}>
                      {t(answering ? "ai.talk.toOther" : "ai.talk.toAnswer")}
                    </button>
                  ) : null
                }
              />
            </div>
          </>
        )}
      </div>
    </Frame>
  );
}
