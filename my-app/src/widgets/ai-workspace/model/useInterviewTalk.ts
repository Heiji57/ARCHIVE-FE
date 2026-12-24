import { useState } from "react";
import type { AiInterviewQuestion, AiMessageContext, AiRetroInterview } from "@/entities/ai/model/types";
import { useTranslation } from "@/shared/lib/i18n";
import type { AnswerDraft, InterviewDraft } from "./interview";
import { createKeyedStore } from "./keyedStore";
import { setInterviewDraft, useInterviewDraft } from "./interviewDrafts";
import { buildReply, currentQuestion, isSkipCommand, reask, skipRest, spoken } from "./interviewTalk";
import { SENT_ELSEWHERE, type SendFailure } from "./useAiChat";
import { useAiErrorText } from "./useAiErrorText";

/** 답을 보내는 중인 질문 묶음. 빗금이와 AI 탭은 busy 가 따로라, 같은 답을 두 번 보내지 않게 여기서 함께 막는다. */
const submitting = new Set<string>();
/** 답을 보낸 질문 묶음. 다른 화면이 메시지를 다시 읽기 전에 처음부터 또 묻지 않게. */
const answered = createKeyedStore<true>();

export interface InterviewTalkApi {
  interview: AiRetroInterview;
  draft: InterviewDraft;
  /** 지금 묻는 질문. 모두 답했으면 null(보내는 중이거나 보내지 못한 상태). */
  current: AiInterviewQuestion | null;
  /** 입력칸이 답을 받는 중인지. false 면 다른 부탁을 적는 중. */
  answering: boolean;
  setAnswering: (on: boolean) => void;
  /** 지금 질문에 적던 글. */
  text: string;
  setText: (text: string) => void;
  /** 답한다. 답이 될 수 없는 글이면 적은 글을 그대로 두고 안내를 띄운다. */
  answer: (text: string) => void;
  skip: () => void;
  skipAll: () => void;
  /** 이미 한 답을 다시 한다. */
  redo: (q: AiInterviewQuestion) => void;
  /** 모은 답을 보낸다(마지막 답 뒤에는 저절로). */
  submit: () => void;
  error: string | null;
}

/**
 * 회고 질문을 대화로 하나씩 묻는 상태(빗금이, AI 탭). interview 가 null 이면 물을 것이 없다.
 * 마지막 질문까지 끝나면 답을 모아 한 번에 보낸다. 보내기가 실패하면 답을 그대로 두고 오류를 보인다.
 */
export function useInterviewTalk(
  interview: AiRetroInterview | null,
  busy: boolean,
  onSend: (text: string, context: AiMessageContext) => Promise<SendFailure | null>,
): InterviewTalkApi | null {
  const { t } = useTranslation();
  const errors = useAiErrorText();
  const id = interview?.id ?? "";
  const draft = useInterviewDraft(id);
  const [failed, setFailed] = useState<{ id: string; text: string } | null>(null);
  /** 답을 미뤄 두고 다른 부탁을 적는 중인 질문 묶음. */
  const [aside, setAside] = useState<string | null>(null);
  const isAnswered = answered.useValue(id);
  if (!interview || isAnswered) return null;

  const current = currentQuestion(interview, draft);

  const send = async (answers: InterviewDraft) => {
    if (busy || submitting.has(id)) return;
    setFailed(null);
    const reply = buildReply(interview, answers);
    submitting.add(id);
    const failure = await onSend(t(reply.skip ? "ai.interview.sentSkip" : "ai.interview.sent"), { retroInterview: reply }).finally(() =>
      submitting.delete(id),
    );
    if (failure && failure.code !== SENT_ELSEWHERE) setFailed({ id, text: errors.failure(failure) });
    else {
      answered.set(id, true);
      setInterviewDraft(id, null);
    }
  };
  /** 답을 적어 두고, 더 물을 것이 없으면 보낸다. */
  const commit = (next: InterviewDraft) => {
    if (busy) return;
    setAside(null);
    setFailed(null);
    setInterviewDraft(id, next);
    if (!currentQuestion(interview, next)) void send(next);
  };
  const put = (q: AiInterviewQuestion, d: AnswerDraft) => commit({ ...draft, [q.id]: { ...draft[q.id], ...d } });

  return {
    interview,
    draft,
    current,
    answering: !!current && aside !== id,
    setAnswering: (on) => setAside(on ? null : id),
    text: current ? (draft[current.id]?.text ?? "") : "",
    setText: (text) => {
      if (current) setInterviewDraft(id, { ...draft, [current.id]: { ...draft[current.id], text } });
    },
    answer: (text) => {
      if (!current || !text.trim()) return;
      const said = isSkipCommand(current, text, t("ai.talk.skip")) ? { skipped: true } : spoken(current, text);
      if (said) put(current, said);
      else setFailed({ id, text: t("ai.talk.scaleOnly") });
    },
    skip: () => current && put(current, { skipped: true }),
    skipAll: () => commit(skipRest(interview, draft)),
    redo: (q) => {
      if (busy) return;
      setAside(null);
      setFailed(null);
      setInterviewDraft(id, { ...draft, [q.id]: reask(q, draft[q.id]) });
    },
    submit: () => void send(draft),
    error: failed?.id === id ? failed.text : null,
  };
}
