import { useLayoutEffect, useRef } from "react";

/**
 * 글자를 정한 폭(시안 단위)에 꼭 맞게 키운다. 상자 안의 [data-m] 요소를 재고 상자의 글자 크기를 정한다.
 * 결과는 --u 의 배수라 창 크기가 바뀌어도 다시 잴 필요가 없다. 웹 글꼴이 늦게 오면 한 번 더 잰다.
 */
export function useFit<T extends HTMLElement>(text: string, width: number, cap: number) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    let alive = true;
    const fit = () => {
      if (!alive) return;
      const m = box.querySelector<HTMLElement>("[data-m]") ?? box;
      box.style.fontSize = "100px";
      const w = m.offsetWidth;
      box.style.fontSize = `calc(${w ? Math.min(cap, (width * 100) / w) : 100} * var(--u))`;
    };
    fit();
    void document.fonts?.ready.then(fit);
    return () => {
      alive = false;
    };
  }, [text, width, cap]);
  return ref;
}
