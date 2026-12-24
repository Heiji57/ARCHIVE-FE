/**
 * 회고 질문을 대화로 하나씩 묻는 계산. 서버에는 마지막 답까지 모아 한 번에 보낸다.
 * 적던 답은 interviewDrafts 에 두어 빗금이와 AI 탭이 이어 쓴다.
 */
import type {
  AiInterviewQuestion,
  AiInterviewRetro,
  AiRetroInterview,
  AiRetroInterviewReply,
} from "@/entities/ai/model/types";
import { answerOf, buildAnswers, type AnswerDraft, type InterviewDraft } from "./interview";

/** 이 질문이 끝났는지. 글은 보내기를 눌러야(said) 답이다 — 적다 만 글로 다음 질문에 넘어가지 않게. */
export function isSettled(q: AiInterviewQuestion, d: AnswerDraft | undefined): boolean {
  if (!d) return false;
  if (d.skipped) return true;
  const typed = q.kind === "text" || (q.kind === "choice" && !!d.custom);
  return answerOf(q, d) !== null && (!typed || !!d.said);
}

/** 지금 물을 질문. 모두 끝났으면 null. */
export function currentQuestion(interview: AiRetroInterview, draft: InterviewDraft): AiInterviewQuestion | null {
  return interview.questions.find((q) => !isSettled(q, draft[q.id])) ?? null;
}

/** 적은 글이 "건너뛰기" 명령인지. 같은 글자의 보기가 있으면 그 보기를 고른 것이다. */
export const isSkipCommand = (q: AiInterviewQuestion, raw: string, command: string): boolean =>
  raw.trim() === command && !(q.kind === "choice" && q.options.includes(command));

/** 입력칸에 적어 보낸 글 → 답. 답이 될 수 없으면(빈 글, 1~5 가 아닌 점수) null. */
export function spoken(q: AiInterviewQuestion, raw: string): AnswerDraft | null {
  const text = raw.trim();
  if (!text) return null;
  if (q.kind === "scale") {
    const n = /^([1-5])\s*점?$/.exec(text);
    return n ? { scale: Number(n[1]), text: "", said: true, skipped: false } : null;
  }
  if (q.kind === "choice")
    return q.options.includes(text)
      ? { choice: text, custom: false, text: "", said: true, skipped: false }
      : { choice: null, custom: true, text, said: true, skipped: false };
  return { text, said: true, skipped: false };
}

/** 답한 질문을 다시 묻는다. 적은 글은 남겨 입력칸에서 고칠 수 있게 한다. */
export const reask = (q: AiInterviewQuestion, d: AnswerDraft | undefined): AnswerDraft => ({
  text: q.kind === "scale" ? "" : (d?.text ?? ""),
  choice: null,
  custom: false,
  scale: null,
  said: false,
  skipped: false,
});

/** 아직 답하지 않은 질문을 모두 건너뛴다. */
export function skipRest(interview: AiRetroInterview, draft: InterviewDraft): InterviewDraft {
  const next = { ...draft };
  for (const q of interview.questions) if (!isSettled(q, draft[q.id])) next[q.id] = { ...draft[q.id], skipped: true };
  return next;
}

/** 보낼 대답. 답이 하나도 없으면 전부 건너뛴 것(skip). */
export function buildReply(interview: AiRetroInterview, draft: InterviewDraft): AiRetroInterviewReply {
  const answers = buildAnswers(interview, draft);
  return { id: interview.id, answers, skip: Object.keys(answers).length === 0 };
}

export interface TalkRow {
  question: AiInterviewQuestion;
  /** 이 질문 앞에 붙일 회고 이름. 오늘 새로 쓰는 회고 하나뿐이면 붙이지 않는다. */
  retro: AiInterviewRetro | null;
}

export function talkRows(interview: AiRetroInterview, shown: AiInterviewQuestion[], todayKey: string): TalkRow[] {
  const same = (a: { date: string; type: string }, b: { date: string; type: string }) => a.date === b.date && a.type === b.type;
  const plain =
    interview.questions.every((q) => q.type === "daily" && q.date === todayKey) &&
    interview.retros.length <= 1 &&
    interview.retros[0]?.mode !== "edit";
  return shown.map((q, i) => ({
    question: q,
    retro:
      plain || (i > 0 && same(shown[i - 1], q))
        ? null
        : (interview.retros.find((r) => same(r, q)) ?? { date: q.date, type: q.type, mode: "create" }),
  }));
}
