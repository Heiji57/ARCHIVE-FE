import { useEffect, type RefObject } from "react";
import { useUserMinutes } from "@/app/providers/useToday";
import { SCENE_H, dayPartOf, sceneSvg } from "@/shared/lib/dayPart";

/**
 * 머리줄 뒤 "얇은 풍경"을 본문(.sh-main)의 자리와 폭에 맞춰 `--scene` 으로 넣는다(모양은 styles/widgets/scene.css).
 * 때(아침·낮·저녁·밤)는 로그인한 사용자의 시간대로 정하고 시간이 지나면 저절로 바뀐다.
 */
export function useScene(ref: RefObject<HTMLElement | null>, enabled: boolean): void {
  const part = dayPartOf(useUserMinutes());
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let frame = 0;
    const draw = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      if (w < 1) return;
      const image = `url("data:image/svg+xml,${encodeURIComponent(sceneSvg(w, part))}")`;
      el.style.setProperty("--scene", `${image} ${r.left}px ${r.top}px / ${w}px ${SCENE_H}px no-repeat fixed`);
    };
    const later = () => {
      frame ||= requestAnimationFrame(draw);
    };
    draw();
    // 사이드바·오른쪽 패널을 여닫거나 창 크기가 바뀌면 본문 폭이 바뀐다.
    const ro = new ResizeObserver(later);
    ro.observe(el);
    window.addEventListener("resize", later);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("resize", later);
      el.style.removeProperty("--scene");
    };
  }, [ref, enabled, part]);
}
