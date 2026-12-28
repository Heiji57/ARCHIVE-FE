import { useEffect, useRef, useState } from "react";

/**
 * AI 캐릭터가 하는 일. 움직임은 pet.css.
 * idle 쉼 · think 생각(걷기) · look 찾아보기(두리번) · read 읽기(눈이 줄을 따라감) · make 쓰기(가로획을 긋기)
 * ask 대답을 기다림(갸웃) · act 적용하는 중(카드를 받아 넣기) · undo 되돌리는 중(카드를 뱉어내기) · done 마침(뛰기) · fail 실패(도리도리)
 */
export type PetState = "idle" | "think" | "look" | "read" | "make" | "ask" | "act" | "undo" | "done" | "fail";

/**
 * 서버의 진행 문장("할 일을 찾고 있어요")을 동작으로. 문장에 종류 값이 따로 없어 끝말로 가린다
 * (백엔드 ai/application/services/tools 의 step 문장, 한국어·영어). 모르는 문장이면 생각하는 중으로 둔다.
 */
export function stepState(step: string): PetState {
  if (/읽고 있어요|^Reading\b/.test(step)) return "read";
  if (/(만들고|정리하고) 있어요|^Preparing\b/.test(step)) return "make";
  if (/(확인하고|찾고) 있어요|^(Checking|Searching)\b/.test(step)) return "look";
  return "think";
}

/** 진행 중인 차례의 동작. 답 글이 오기 시작했으면 쓰는 중. */
export function turnState(turn: { steps: string[]; text: string } | undefined): PetState {
  if (!turn) return "think";
  if (turn.text) return "make";
  const step = turn.steps.at(-1);
  return step ? stepState(step) : "think";
}

/** 한 동작을 적어도 이만큼은 보인다. 카드를 넣고 빼는 동작은 한 바퀴(pet.css 1.1s)를 다 보인다. */
const holdMs = (state: PetState) => (state === "act" || state === "undo" ? 1100 : 700);

/** 진행 문장이 순식간에 지나가도 동작이 깜빡이지 않게 붙든다. 그사이 것은 건너뛰고 마지막 것만. */
export function useSteadyState(next: PetState): PetState {
  const [shown, setShown] = useState(next);
  const since = useRef(0);
  useEffect(() => {
    if (next === shown) return;
    const id = window.setTimeout(
      () => {
        since.current = Date.now();
        setShown(next);
      },
      Math.max(0, since.current + holdMs(shown) - Date.now()),
    );
    return () => window.clearTimeout(id);
  }, [next, shown]);
  return shown;
}
