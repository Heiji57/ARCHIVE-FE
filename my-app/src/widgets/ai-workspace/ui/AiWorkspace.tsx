/**
 * AI 비서 화면(실제 모드) — 시안 `prototypes/linear-shell/d-ai.html`(g1, 결과 2, 배경 10) 모양.
 *  - 왼쪽 사이드바: "AI 비서 · 새 대화" + "지난 대화" 목록(지우기).
 *  - 빈 화면: 인사 두 줄 + 가운데 입력창 + 제안 칩. 배경은 왼쪽 위·오른쪽 아래 인디고 빗금(대화 중에는 절반으로 옅게).
 *  - 대화: 부탁 한 줄 + 상태, 진행 막대와 단계 문구, 답, 결과 표(넣음/뺌, N개 추가, 되돌리기). 아래 고정 입력창.
 * 서버 전용 기능 — 데모는 AiHome(대본)이 그린다.
 *
 * 보안(지시서 7장):
 *  - 답·메시지·제안·toolCalls 는 PlainText(텍스트 노드)로만 그린다 — 이미지·HTML·링크 미리보기 없음.
 *  - 외부 데이터를 읽은 대화는 범위가 좁다는 안내와 "새 대화" 버튼을 대화 위에 둔다.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import type { AiMessage, AiUsage } from "@/entities/ai/model/types";
import { apiErrorMessageKey, apiGetAiUsage } from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import {
  AI_CONVERSATION_DELETED_EVENT,
  AI_CONVERSATION_UPDATED_EVENT,
  OPEN_CONVERSATION_EVENT,
  emitAppEvent,
  onAppEvent,
} from "@/shared/lib/appEvents";
import { ABORTED, SENT_ELSEWHERE, useAiChat, type AiTurn, type SendFailure } from "../model/useAiChat";
import { PlainText, ToolCallsText } from "./PlainText";
import { ProposalCard } from "./ProposalCard";
// 시안 결과 화면의 공통 모양(ag-·ap-: 인사, 칩, 스레드, 결과 표, 진행 막대)은 데모(AiHome)와 같은 CSS 를 쓴다.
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

/** 메시지를 "부탁 하나 + 그 답들" 묶음으로. */
interface Exchange {
  key: string;
  ask: AiMessage | null;
  answers: AiMessage[];
}
function groupExchanges(messages: AiMessage[]): Exchange[] {
  const out: Exchange[] = [];
  for (const m of messages) {
    if (m.role === "user" || out.length === 0) out.push({ key: m.id, ask: m.role === "user" ? m : null, answers: [] });
    if (m.role === "assistant") out[out.length - 1].answers.push(m);
  }
  return out;
}

/** 진행 막대(시안 aiv ap2): 지나간 단계는 옅게, 지금 단계는 밝게. 서버가 단계 수를 미리 주지 않으므로 받은 만큼 + 1칸. */
function LiveProgress({ steps, label }: { steps: string[]; label: string }) {
  const n = Math.max(3, steps.length + 1);
  return (
    <div className="ap2-run" aria-live="polite">
      <div className="ap-seg" style={{ "--n": n } as React.CSSProperties}>
        {Array.from({ length: n }, (_, j) => (
          <i key={j} className={j < steps.length ? "ok" : j === steps.length ? "on" : ""} />
        ))}
      </div>
      <span>{steps[steps.length - 1] ?? label}</span>
    </div>
  );
}

/** 시안 입력창: 테두리 있는 글 칸 + 안쪽 아래 도구 줄(빠른 채우기, 보내기). */
function Composer({
  value,
  onChange,
  onSend,
  busy,
  placeholder,
  tools,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  busy: boolean;
  placeholder: string;
  tools?: ReactNode;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const ta = ref.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(260, ta.scrollHeight + 2)}px`;
  }, [value]);
  return (
    <form
      className="aw-cmp"
      onSubmit={(e) => {
        e.preventDefault();
        onSend();
      }}
    >
      <textarea
        ref={ref}
        rows={1}
        maxLength={4000}
        placeholder={placeholder}
        aria-label={t("ai.home.placeholder")}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            onSend();
          }
        }}
      />
      <div className="aw-cbar">
        {tools}
        <span className="sp" />
        <button type="submit" className="aw-go" disabled={busy || !value.trim()} aria-label={t("ai.send")}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 19V5M6 11l6-6 6 6" />
          </svg>
        </button>
      </div>
    </form>
  );
}

/** 셸 틀(사이드바 가운데, 상단 도구 막대, 본문). 페이지가 ShellPage 를 넘긴다(app-shell ↔ ai-workspace 순환 import 방지). */
export type AiWorkspaceFrame = ComponentType<{ sidebar?: ReactNode; toolbar?: ReactNode; children?: ReactNode }>;

/** 실제 모드의 AI 비서 화면(AiPage 가 데모가 아닐 때만 그린다). 대화 목록은 셸 사이드바에 그린다. */
export function AiWorkspace({ frame: Frame }: { frame: AiWorkspaceFrame }) {
  const { t } = useTranslation();
  const { state } = useArchiveApp();
  const [initialId] = useState(conversationIdFromUrl);
  const chat = useAiChat(initialId);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  const { turns, messages, proposals, select } = chat;
  const busy = turns.some((tn) => !tn.errorCode);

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

  // 새 차례·진행이 오면 스레드 맨 아래로.
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, turns, proposals.length]);

  const startNew = () => {
    setSendError(null);
    chat.startNew();
  };

  const exchanges = useMemo(() => groupExchanges(messages), [messages]);
  const liveByAsk = useMemo(() => new Map(turns.map((tn) => [tn.userMessageId, tn])), [turns]);
  // 진행 중 차례의 제안은 그 차례 아래에, 끝난 제안은 지난 대화 뒤에. 같은 id 는 한 번만.
  const liveIds = useMemo(() => new Set(turns.flatMap((tn) => tn.proposals.map((p) => p.id))), [turns]);
  const settled = proposals.filter((p) => !liveIds.has(p.id));
  const anyTainted = [...proposals, ...turns.flatMap((tn) => tn.proposals)].some((p) => p.provenance.tainted);
  // 끝난 제안은 마지막으로 끝난 묶음(진행 중 묶음 바로 앞, 없으면 맨 끝 묶음)의 답 아래에 붙인다.
  // 서버가 제안과 메시지를 잇는 값을 주지 않으므로 대화의 끝난 제안을 한곳에 모은다.
  // 실패한 차례(errorCode)는 안내만 남아 있으므로 "진행 중"으로 치지 않는다.
  const firstLive = exchanges.findIndex((x) => {
    const tn = x.ask ? liveByAsk.get(x.ask.id) : undefined;
    return !!tn && !tn.errorCode;
  });
  const settledAt = (firstLive === -1 ? exchanges.length : firstLive) - 1;
  const settledCards = settled.map((p) => (
    <ProposalCard key={p.id} variant="table" proposal={p} onChange={chat.replaceProposal} onStartNew={startNew} />
  ));

  const failureText = (f: SendFailure) => {
    const key = apiErrorMessageKey(f.code);
    if (!key) return t("auth.error.network");
    return t(key, f.details ? { used: f.details.used, limit: f.details.limit } : { used: "?", limit: "?" });
  };
  const errorText = (code: string) => {
    const key = apiErrorMessageKey(code);
    return key ? t(key, { used: "?", limit: "?" }) : t("error.INTERNAL_ERROR");
  };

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
      if (failure.code !== ABORTED) setSendError(failureText(failure));
      setDraft((cur) => (cur ? cur : text));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- failureText 는 t 에만 의존
    [chat.send, t, busy],
  );

  const name = state.currentUser?.displayName || state.currentUser?.email?.split("@")[0] || "";
  const hasThread = !!chat.activeId || messages.length > 0 || turns.length > 0;

  const liveTurn = (tn: AiTurn) => (
    <>
      {!tn.text && !tn.errorCode ? (
        <>
          <LiveProgress steps={tn.steps} label={t("ai.thinking")} />
          <div className="ap-sk" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        </>
      ) : null}
      {tn.text ? <PlainText text={tn.text} className="ap-say" /> : null}
      {tn.proposals.map((p) => (
        <ProposalCard key={p.id} variant="table" proposal={p} onChange={chat.replaceProposal} onStartNew={startNew} />
      ))}
      {tn.errorCode ? (
        <p className="aw-err" role="alert">
          {errorText(tn.errorCode)}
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

  const fillTools = (
    <>
      <button type="button" className="aw-tool" onClick={() => setDraft(SUGGESTIONS[0].ask)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="4" />
          <path d="m8.5 12 2.5 2.5 4.5-5" />
        </svg>
        {t("ai.result.col.todo")}
      </button>
      <button type="button" className="aw-tool" onClick={() => setDraft(SUGGESTIONS[1].ask)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 3h9l3 3v15H6z" />
          <path d="M9 11h6M9 15h4" />
        </svg>
        {t("ai.result.retro")}
      </button>
    </>
  );

  return (
    <Frame sidebar={sidebar} toolbar={toolbar}>
      <div className={`ag-page aw-page ${hasThread ? "talk" : "land"}`}>
        <div className="aw-bg" aria-hidden="true" />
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
                value={draft}
                onChange={setDraft}
                onSend={() => void submit(draft)}
                busy={busy}
                placeholder={t("ai.home.placeholder")}
                tools={fillTools}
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
                {anyTainted ? (
                  <div className="aw-scope" role="note">
                    <span>{t("ai.scopeHint")}</span>
                    <button type="button" className="ap-b" onClick={startNew}>
                      {t("ai.newConversation")}
                    </button>
                  </div>
                ) : null}
                {chat.loadError ? <p className="aw-err">{errorText(chat.loadError)}</p> : null}
                {exchanges.map((x, i) => {
                  const tn = x.ask ? liveByAsk.get(x.ask.id) : undefined;
                  const running = !!tn && !tn.errorCode;
                  return (
                    <div key={x.key} className="aw-group">
                      {i === 0 && settledAt < 0 ? settledCards : null}
                      <article className="ag-turn">
                        {x.ask ? (
                          <div className="ap-hd">
                            <PlainText text={x.ask.content} className="ap-q" />
                            {running ? <span className="ap-st run">{t("ai.status.run")}</span> : null}
                          </div>
                        ) : null}
                        {x.answers.map((m) => (
                          <div key={m.id} className="aw-ans">
                            <PlainText text={m.content} className="ap-say" />
                            <ToolCallsText toolCalls={m.toolCalls} label={t("ai.toolCalls")} />
                          </div>
                        ))}
                        {i === settledAt ? settledCards : null}
                        {tn ? liveTurn(tn) : null}
                      </article>
                    </div>
                  );
                })}
                {exchanges.length === 0 ? settledCards : null}
              </div>
            </div>
            <div className="ag-dock">
              {sendError ? (
                <p className="aw-err" role="alert">
                  {sendError}
                </p>
              ) : null}
              <Composer
                value={draft}
                onChange={setDraft}
                onSend={() => void submit(draft)}
                busy={busy}
                placeholder={t("ai.thread.placeholder")}
                tools={fillTools}
              />
            </div>
          </>
        )}
      </div>
    </Frame>
  );
}
