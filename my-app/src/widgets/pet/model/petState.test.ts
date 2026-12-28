import { describe, expect, it } from "vitest";
import { stepState, turnState } from "./petState";

describe("AI 캐릭터 동작", () => {
  it("진행 문장을 동작으로 바꾼다(한국어·영어)", () => {
    const cases = {
      look: ["할 일을 찾고 있어요", "일정을 확인하고 있어요", "Searching your todos", "Checking your schedule"],
      read: ["회고를 읽고 있어요", "Reading your AI summary"],
      make: ["제안을 만들고 있어요", "여쭤볼 것을 정리하고 있어요", "Preparing a proposal", "Preparing a few questions"],
      think: ["처음 보는 문장", ""],
    };
    for (const [state, steps] of Object.entries(cases)) for (const s of steps) expect(stepState(s)).toBe(state);
  });

  it("마지막 진행 문장을 따르고, 답이 오면 쓰는 중", () => {
    expect(turnState(undefined)).toBe("think");
    expect(turnState({ steps: [], text: "" })).toBe("think");
    expect(turnState({ steps: ["할 일을 찾고 있어요", "회고를 읽고 있어요"], text: "" })).toBe("read");
    expect(turnState({ steps: ["회고를 읽고 있어요"], text: "오늘은" })).toBe("make");
  });
});
