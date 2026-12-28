import type { PetState } from "@/widgets/pet";
import { createKeyedStore } from "./keyedStore";

/** 제안을 적용하거나 되돌리는 동안과 그 직후의 캐릭터 동작. 카드(AI 탭)와 옆자리 패널이 같이 본다. */
interface Act {
  proposalId: string;
  state: PetState;
}
const KEY = "now";
const store = createKeyedStore<Act>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** 결과(마침·실패)는 잠깐 보이고 사라진다. */
const RESULT_MS = 1800;

export function setAct(proposalId: string, state: "act" | "undo" | "done" | "fail" | null): void {
  clearTimeout(timer);
  store.set(KEY, state ? { proposalId, state } : null);
  if (state === "done" || state === "fail") timer = setTimeout(() => store.set(KEY, null), RESULT_MS);
}

/** 지금 동작. proposalId 를 주면 그 제안의 것만. */
export function useAct(proposalId?: string): PetState | null {
  const now = store.useValue(KEY);
  return now && (!proposalId || now.proposalId === proposalId) ? now.state : null;
}
