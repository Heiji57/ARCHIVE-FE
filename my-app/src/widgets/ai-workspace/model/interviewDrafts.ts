import type { InterviewDraft } from "./interview";
import { createKeyedStore } from "./keyedStore";

/** 회고 질문에 적던 답(질문 묶음 id 별). 빗금이에서 적던 답이 AI 탭에서도 이어진다. 보내고 나면 지운다. */
const EMPTY: InterviewDraft = {};
const store = createKeyedStore<InterviewDraft>();

export const setInterviewDraft = store.set;

export function useInterviewDraft(id: string): InterviewDraft {
  return store.useValue(id) ?? EMPTY;
}
