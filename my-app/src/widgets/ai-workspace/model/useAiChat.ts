/**
 * AI 대화 상태 — 대화 목록·메시지·진행 중 차례(SSE)·제안.
 *
 * 흐름(지시서 5.1):
 *  1) POST /ai/conversations (없으면 만든다)
 *  2) POST .../messages → 202, data.id = 보낸 사용자 메시지 id
 *  3) GET .../stream?after={그 id} 구독 — replyTo 가 다른 이벤트는 무시(ai.ts streamAiTurn)
 *  4) done/error/닫힘 → 메시지·제안을 다시 읽는다
 * 차례가 겹쳐도(답 진행 중 두 번째 메시지) 차례마다 따로 구독하므로 두 번째 스트림이 첫 번째 답으로 닫히지 않는다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AiConversation,
  AiMessage,
  AiMessageContext,
  AiProposal,
  AiRetroInterview,
} from "@/entities/ai/model/types";
import {
  apiCreateAiConversation,
  apiDeleteAiConversation,
  apiListAiConversations,
  apiListAiMessages,
  apiListConversationProposals,
  apiSendAiMessage,
  isApiError,
  streamAiTurn,
} from "@/shared/api";

/** 진행 중인 한 차례(보낸 사용자 메시지 id 기준). */
export interface AiTurn {
  userMessageId: string;
  steps: string[];
  /** 완성된 답을 잘라 보내는 조각을 이어 붙인 것(토큰 실시간 아님). */
  text: string;
  proposals: AiProposal[];
  /** 회고를 쓰기 전에 묻는 질문. 있으면 같은 내용의 글(text) 대신 카드로 그린다. */
  interview: AiRetroInterview | null;
  /** 실패 코드(AI_LLM_UNAVAILABLE, INTERNAL_ERROR, TIMEOUT …). */
  errorCode: string | null;
}

/**
 * 전송이 중단됨(대화를 만드는 사이 다른 대화로 옮김·화면 이탈). 실패와 구분해 입력 글만 되돌린다.
 * 메시지가 이미 서버에 갔을 수도 있다(그 대화로 돌아가면 보인다).
 */
export const ABORTED = "ABORTED";

/**
 * 메시지는 이미 서버(원래 대화)로 갔지만 그사이 다른 대화로 옮겨 화면에 이어 붙이지 않은 경우.
 * 입력 글은 되돌리지 않고 "그 대화에 보냈어요" 안내만 한다(돌아가면 답이 보인다).
 */
export const SENT_ELSEWHERE = "SENT_ELSEWHERE";

export interface SendFailure {
  code: string;
  details?: { used: number; limit: number } | null;
}

export interface UseAiChatOptions {
  /**
   * 대화 목록을 읽을지(기본 true). 빗금이처럼 한 대화만 이어 가는 곳은 목록이 필요 없으므로 끈다
   * (화면마다 목록 요청을 보내지 않게).
   */
  listConversations?: boolean;
}

export function useAiChat(initialConversationId: string | null, options: UseAiChatOptions = {}) {
  const listConversations = options.listConversations ?? true;
  const [conversations, setConversations] = useState<AiConversation[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [proposals, setProposals] = useState<AiProposal[]>([]);
  const [turns, setTurns] = useState<AiTurn[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** 메시지를 보내는 중(202 를 받기 전). 그사이 카드·입력창에서 두 번 보내지 않게 한다. */
  const [sending, setSending] = useState(false);
  /** 차례별 구독 해제 함수. 대화를 바꾸거나 화면을 떠나면 모두 끊는다. */
  const streams = useRef(new Map<string, () => void>());
  // 비동기 콜백(SSE·응답)에서 "지금 보고 있는 대화"를 확인하는 용도. 바꾸는 곳은 이벤트 핸들러뿐이다.
  const activeRef = useRef(activeId);

  const stopAll = useCallback(() => {
    for (const stop of streams.current.values()) stop();
    streams.current.clear();
  }, []);

  /** 화면을 떠난 뒤 늦게 도착한 응답으로 상태를 바꾸거나 스트림을 열지 않기 위한 표시. */
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopAll();
    };
  }, [stopAll]);

  const refreshConversations = useCallback(() => {
    if (!listConversations) return;
    apiListAiConversations()
      .then(setConversations)
      .catch((e) => {
        setConversations([]);
        setLoadError(isApiError(e) ? e.code : "NETWORK");
      });
  }, [listConversations]);

  useEffect(() => {
    refreshConversations();
  }, [refreshConversations]);

  const reloadConversation = useCallback(
    (id: string): Promise<void> =>
      Promise.all([apiListAiMessages(id), apiListConversationProposals(id)])
        .then(([msgs, props]) => {
          if (activeRef.current !== id) return;
          setMessages(msgs);
          setProposals(props);
          setLoadError(null);
        })
        .catch((e: unknown) => {
          if (activeRef.current !== id) return;
          setLoadError(isApiError(e) ? e.code : "NETWORK");
        }),
    [],
  );

  // 처음 들어올 때(알림 링크 등으로 대화 id 가 주어지면) 그 대화를 읽는다.
  useEffect(() => {
    if (initialConversationId) void reloadConversation(initialConversationId);
  }, [initialConversationId, reloadConversation]);

  /** 다른 대화로 전환 — 진행 중 구독을 끊고 새로 읽는다. */
  const switchTo = useCallback(
    (id: string | null) => {
      stopAll();
      activeRef.current = id;
      setActiveId(id);
      setTurns([]);
      setMessages([]);
      setProposals([]);
      setLoadError(null);
      if (id) void reloadConversation(id);
    },
    [reloadConversation, stopAll],
  );

  const updateTurn = (userMessageId: string, fn: (t: AiTurn) => AiTurn) =>
    setTurns((cur) => cur.map((t) => (t.userMessageId === userMessageId ? fn(t) : t)));

  const finishTurn = useCallback(
    (conversationId: string, userMessageId: string, keepError: boolean) => {
      streams.current.get(userMessageId)?.();
      streams.current.delete(userMessageId);
      void reloadConversation(conversationId).then(() => {
        // 실패한 차례는 안내를 남기고, 끝난 차례는 서버 메시지로 대체되므로 지운다.
        setTurns((cur) =>
          keepError
            ? cur
            : cur.filter((t) => t.userMessageId !== userMessageId || t.errorCode !== null),
        );
      });
      refreshConversations();
    },
    [reloadConversation, refreshConversations],
  );

  /** 메시지 보내기. context 는 회고 질문에 답할 때만(text 에 다른 부탁을 섞지 않는다). 실패하면 SendFailure(429 사용량 초과 등)를 돌려준다. */
  const send = useCallback(
    async (text: string, context?: AiMessageContext): Promise<SendFailure | null> => {
      let conversationId = activeRef.current;
      setSending(true);
      try {
        if (!conversationId) {
          const conv = await apiCreateAiConversation();
          // 만드는 사이 화면을 떠났거나 다른 대화를 골랐으면 여기서 멈춘다.
          if (!mountedRef.current || activeRef.current !== null) return { code: ABORTED };
          conversationId = conv.id;
          activeRef.current = conv.id;
          setActiveId(conv.id);
          setConversations((cur) => [conv, ...(cur ?? [])]);
        }
        const sent = await apiSendAiMessage(conversationId, text, context);
        // 응답에 대답이 빠져 있어도 카드가 바로 "답함"이 되게 보낸 값을 붙인다.
        const userMsg = { ...sent, retroInterview: sent.retroInterview ?? context?.retroInterview ?? null };
        const convId = conversationId;
        // 보내는 사이 언마운트·대화 전환이면 상태 갱신·스트림 열기를 하지 않는다
        // (그 대화로 돌아오면 메시지 목록을 다시 읽어 답이 보인다).
        if (!mountedRef.current || activeRef.current !== convId) return { code: SENT_ELSEWHERE };
        setMessages((cur) => [...cur, userMsg]);
        setTurns((cur) => [
          ...cur,
          { userMessageId: userMsg.id, steps: [], text: "", proposals: [], interview: null, errorCode: null },
        ]);
        let ended = false;
        const stop = streamAiTurn(convId, userMsg.id, {
          onEvent: (ev) => {
            if (activeRef.current !== convId) return;
            switch (ev.type) {
              case "step":
                updateTurn(userMsg.id, (t) => ({ ...t, steps: [...t.steps, ev.text] }));
                break;
              case "delta":
                updateTurn(userMsg.id, (t) => ({ ...t, text: t.text + ev.text }));
                break;
              case "proposal":
                updateTurn(userMsg.id, (t) => ({ ...t, proposals: [...t.proposals, ev.proposal] }));
                break;
              case "questions":
                updateTurn(userMsg.id, (t) => ({ ...t, interview: ev.interview }));
                break;
              case "done":
                ended = true;
                finishTurn(convId, userMsg.id, false);
                break;
              case "error":
                ended = true;
                updateTurn(userMsg.id, (t) => ({ ...t, errorCode: ev.code }));
                finishTurn(convId, userMsg.id, true);
                break;
            }
          },
          onClose: () => {
            // done 없이 닫히면(최대 420초 등) 서버 상태를 다시 읽는다.
            if (!ended) finishTurn(convId, userMsg.id, false);
          },
          onError: (e) => {
            if (ended) return;
            ended = true;
            updateTurn(userMsg.id, (t) => ({
              ...t,
              errorCode: isApiError(e) ? e.code : "INTERNAL_ERROR",
            }));
            finishTurn(convId, userMsg.id, true);
          },
        });
        streams.current.set(userMsg.id, stop);
        return null;
      } catch (e) {
        if (isApiError(e)) {
          const d = e.code === "AI_USAGE_LIMIT_EXCEEDED" ? e.details[0] : undefined;
          return {
            code: e.code,
            details:
              d && typeof d["used"] === "number" && typeof d["limit"] === "number"
                ? { used: d["used"], limit: d["limit"] }
                : null,
          };
        }
        return { code: "NETWORK" };
      } finally {
        setSending(false);
      }
    },
    [finishTurn],
  );

  /** 새 대화 — 다음 메시지를 보낼 때 만든다(빈 대화가 쌓이지 않게). */
  const startNew = useCallback(() => switchTo(null), [switchTo]);

  const remove = useCallback(
    async (id: string) => {
      await apiDeleteAiConversation(id);
      if (activeRef.current === id) startNew();
      refreshConversations();
    },
    [refreshConversations, startNew],
  );

  /** 제안 하나를 서버 응답으로 바꾼다(적용·되돌리기·넘기기 후). */
  const replaceProposal = useCallback((next: AiProposal) => {
    setProposals((cur) =>
      cur.some((p) => p.id === next.id) ? cur.map((p) => (p.id === next.id ? next : p)) : [...cur, next],
    );
    setTurns((cur) =>
      cur.map((t) => ({ ...t, proposals: t.proposals.map((p) => (p.id === next.id ? next : p)) })),
    );
  }, []);

  /** 지금 대화를 다시 읽는다(다른 화면에서 같은 대화의 차례가 끝났을 때). 늘 같은 함수. */
  const reload = useCallback(
    () => (activeRef.current ? reloadConversation(activeRef.current) : Promise.resolve()),
    [reloadConversation],
  );

  return {
    conversations,
    activeId,
    select: switchTo,
    startNew,
    remove,
    messages,
    proposals,
    turns,
    /** 보내는 중이거나 답을 만드는 중. 실패한 차례는 안내만 남은 것이라 치지 않는다. */
    busy: sending || turns.some((t) => !t.errorCode),
    loadError,
    send,
    replaceProposal,
    reload,
  };
}
