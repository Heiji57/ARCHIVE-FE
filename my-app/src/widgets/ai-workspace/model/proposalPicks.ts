import { useMemo } from "react";
import type { AiProposal } from "@/entities/ai/model/types";
import { createKeyedStore } from "./keyedStore";

/** 제안에서 뺀 항목. 답이 끝나면 카드가 자리를 옮겨 새로 그려지므로, 뺀 것이 되살아나지 않게 카드 밖에 둔다. */
const NONE: ReadonlySet<string> = new Set();
const store = createKeyedStore<ReadonlySet<string>>();

export function useProposalPicks(proposal: AiProposal): { selected: Set<string>; toggle: (key: string) => void } {
  const off = store.useValue(proposal.id) ?? NONE;
  const selected = useMemo(() => new Set(proposal.items.map((i) => i.key).filter((k) => !off.has(k))), [proposal.items, off]);
  return {
    selected,
    toggle: (key) => {
      const next = new Set(off);
      if (!next.delete(key)) next.add(key);
      store.set(proposal.id, next);
    },
  };
}
