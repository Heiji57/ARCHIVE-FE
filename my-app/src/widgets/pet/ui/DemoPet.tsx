import { useState } from "react";
import { useTranslation } from "@/shared/lib/i18n";
import type { PetState } from "./Pet";
import { PetPanel, type PetPanelProps } from "./PetPanel";

/** 데모 빗금이: 서버를 부르지 않고 정해진 대본으로 대답한다. */
export function DemoPet(props: Pick<PetPanelProps, "open" | "onOpenChange" | "docked">) {
  const { t } = useTranslation();
  const [state, setState] = useState<PetState>("idle");
  const [input, setInput] = useState("");

  const send = () => {
    if (!input.trim()) return;
    setState("think");
    setInput("");
    setTimeout(() => setState("done"), 1600);
  };

  return (
    <PetPanel
      {...props}
      state={state}
      scrollKey={state}
      thread={
        state === "think" ? (
          <p className="pet-b">생각하는 중…</p>
        ) : state === "done" ? (
          <p className="pet-y">할 일을 추가하거나 옮기고, 회고 초안을 쓸 수 있어요. AI 탭에서 더 자세히 볼 수 있어요.</p>
        ) : null
      }
      value={input}
      onChange={setInput}
      onSend={send}
      placeholder={t("ai.hatch.placeholder")}
    />
  );
}
