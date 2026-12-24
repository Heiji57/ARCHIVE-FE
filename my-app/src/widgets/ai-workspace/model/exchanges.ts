import type { AiMessage, AiRetroInterview } from "@/entities/ai/model/types";
import { interviewStatus } from "./interview";
import type { AiTurn } from "./useAiChat";

/** 대화를 "부탁 하나 + 그 답들 + 진행 중 차례" 묶음으로. AI 탭과 빗금이가 같이 쓴다. */
export interface Exchange {
  key: string;
  ask: AiMessage | null;
  answers: AiMessage[];
  turn: AiTurn | null;
  /**
   * 이 묶음의 회고 질문. 스트림으로 온 것이 저장된 메시지로 이어져도 같은 자리에 한 번만 있어
   * 사라졌다 다시 생기지 않는다.
   */
  interviews: AiRetroInterview[];
}

export function groupExchanges(messages: AiMessage[], turns: AiTurn[] = []): Exchange[] {
  const out: Exchange[] = [];
  const live = new Map(turns.map((t) => [t.userMessageId, t]));
  for (const m of messages) {
    if (m.role === "user") {
      out.push({ key: m.id, ask: m, answers: [], turn: live.get(m.id) ?? null, interviews: [] });
      continue;
    }
    if (out.length === 0) out.push({ key: m.id, ask: null, answers: [], turn: null, interviews: [] });
    out[out.length - 1].answers.push(m);
  }
  for (const x of out) {
    const all = [...x.answers.map((m) => m.interview), x.turn?.interview ?? null];
    for (const i of all) if (i && !x.interviews.some((y) => y.id === i.id)) x.interviews.push(i);
  }
  return out;
}

/**
 * 끝난 제안을 붙일 묶음. 서버가 제안과 메시지를 잇는 값을 주지 않으므로 한곳에 모은다:
 * 진행 중인 묶음 바로 앞, 단 회고 질문을 한 묶음에는 제안이 없으므로 그보다 앞. 없으면 -1(맨 위).
 * 실패한 차례는 안내만 남아 있으므로 진행 중으로 치지 않는다.
 */
export function settledIndex(exchanges: Exchange[]): number {
  const live = exchanges.findIndex((x) => x.turn && !x.turn.errorCode);
  for (let i = (live === -1 ? exchanges.length : live) - 1; i >= 0; i--) {
    if (exchanges[i].interviews.length === 0) return i;
  }
  return -1;
}

/** 지금 답할 수 있는 회고 질문. 없으면 null. */
export function openInterview(exchanges: Exchange[], messages: AiMessage[]): AiRetroInterview | null {
  return exchanges.at(-1)?.interviews.findLast((iv) => interviewStatus(messages, iv.id).kind === "open") ?? null;
}
