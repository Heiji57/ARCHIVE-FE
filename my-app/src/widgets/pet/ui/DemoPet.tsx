import { useEffect, useState } from "react";
import { useTranslation } from "@/shared/lib/i18n";
import type { PetState } from "../model/petState";
import { PetPanel, type PetPanelProps } from "./PetPanel";

/** 정해진 대본: 동작, 진행 문장, 보이는 시간. 끝나면 대답이 남는다. */
const SCRIPT: Array<[PetState, string, number]> = [
  ["think", "생각하는 중…", 1300],
  ["look", "할 일을 찾고 있어요…", 1700],
  ["read", "회고를 읽고 있어요…", 2200],
  ["make", "제안을 만들고 있어요…", 1500],
  ["done", "", 1600],
];

/** 데모 빗금이: 서버를 부르지 않고 정해진 대본으로 대답한다. */
export function DemoPet(props: Pick<PetPanelProps, "open" | "onOpenChange" | "docked">) {
  const { t } = useTranslation();
  /** 대본의 몇 번째인지. null = 아직 부탁하지 않음, SCRIPT.length = 끝남. */
  const [at, setAt] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [state, line] = (at === null ? undefined : SCRIPT[at]) ?? ["idle" as const, ""];

  useEffect(() => {
    if (at === null || at >= SCRIPT.length) return;
    const id = window.setTimeout(() => setAt(at + 1), SCRIPT[at][2]);
    return () => window.clearTimeout(id);
  }, [at]);

  const send = () => {
    if (!input.trim()) return;
    setAt(0);
    setInput("");
  };

  return (
    <PetPanel
      {...props}
      state={state}
      busy={!!line}
      scrollKey={line}
      thread={
        at === null ? null : line ? (
          <p className="pet-b">{line}</p>
        ) : (
          <p className="pet-y">할 일을 추가하거나 옮기고, 회고 초안을 쓸 수 있어요. AI 탭에서 더 자세히 볼 수 있어요.</p>
        )
      }
      value={input}
      onChange={setInput}
      onSend={send}
      placeholder={t("ai.hatch.placeholder")}
    />
  );
}
