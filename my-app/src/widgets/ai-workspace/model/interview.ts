/** 회고 질문의 순수 계산 — 상태, 묶기, 대답 만들기. */
import type {
  AiInterviewAnswers,
  AiInterviewQuestion,
  AiInterviewRetro,
  AiMessage,
  AiRetroInterview,
  AiRetroInterviewReply,
} from "@/entities/ai/model/types";

/** 답 하나의 최대 길이(api.yaml AiRetroInterviewReply.answers). */
export const ANSWER_MAX = 1000;
export const SCALE = [1, 2, 3, 4, 5] as const;

/** 질문 하나에 적던 답. 건너뛰어도 적은 것은 남겨 두어 다시 누르면 돌아온다. */
export interface AnswerDraft {
  text?: string;
  choice?: string | null;
  /** choice 에서 "직접 입력"을 골랐는지 — 고른 보기 대신 text 를 보낸다. */
  custom?: boolean;
  scale?: number | null;
  skipped?: boolean;
  /** 글 답을 보내기까지 눌렀는지. 적다 만 글과 구분한다. */
  said?: boolean;
}
export type InterviewDraft = Record<string, AnswerDraft>;

export type InterviewStatus =
  | { kind: "open" }
  | { kind: "answered"; reply: AiRetroInterviewReply }
  /** 답하지 않고 다른 이야기로 넘어갔다. */
  | { kind: "passed" };

/**
 * 카드 상태. 그 질문 뒤에 같은 id 로 답한 사용자 메시지가 있으면 답함, 다른 사용자 메시지만 있으면 지나감.
 * 아직 메시지 목록에 없는 질문(방금 스트림으로 온 것)은 답할 수 있음.
 */
export function interviewStatus(messages: AiMessage[], id: string): InterviewStatus {
  const reply = messages.find((m) => m.role === "user" && m.retroInterview?.id === id)?.retroInterview;
  if (reply) return { kind: "answered", reply };
  const at = messages.findIndex((m) => m.interview?.id === id);
  if (at === -1) return { kind: "open" };
  return messages.slice(at + 1).some((m) => m.role === "user") ? { kind: "passed" } : { kind: "open" };
}

export function answerOf(q: AiInterviewQuestion, d: AnswerDraft | undefined): string | number | null {
  if (!d || d.skipped) return null;
  if (q.kind === "scale") return d.scale ?? null;
  if (q.kind === "choice" && !d.custom) return d.choice || null;
  return d.text?.trim().slice(0, ANSWER_MAX) || null;
}

/** 보낼 대답. 비었거나 건너뛴 질문은 빼고, 점수는 숫자로. */
export function buildAnswers(interview: AiRetroInterview, draft: InterviewDraft): AiInterviewAnswers {
  const out: AiInterviewAnswers = {};
  for (const q of interview.questions) {
    const a = answerOf(q, draft[q.id]);
    if (a !== null) out[q.id] = a;
  }
  return out;
}

export interface InterviewGroup {
  retro: AiInterviewRetro;
  questions: AiInterviewQuestion[];
}

/** 날짜·종류별 묶음과, 질문 없이 기록만으로 쓸 회고. */
export function groupQuestions(interview: AiRetroInterview): { groups: InterviewGroup[]; silent: AiInterviewRetro[] } {
  const groups = new Map<string, InterviewGroup>();
  const keyOf = (x: { date: string; type: string }) => `${x.type}|${x.date}`;
  for (const q of interview.questions) {
    const k = keyOf(q);
    const g = groups.get(k);
    if (g) g.questions.push(q);
    else
      groups.set(k, {
        retro: interview.retros.find((r) => keyOf(r) === k) ?? { date: q.date, type: q.type, mode: "create" },
        questions: [q],
      });
  }
  return { groups: [...groups.values()], silent: interview.retros.filter((r) => !groups.has(keyOf(r))) };
}
