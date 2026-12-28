import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";

/** 배열에서 한 항목을 from 자리에서 to 자리로 옮긴 새 배열. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** 끄는 줄의 가운데(center)가 놓일 자리: 가운데가 가장 가까운 줄. mids 는 끌기 전 줄들의 가운데 y. */
export function dropIndex(mids: readonly number[], center: number): number {
  let to = 0;
  mids.forEach((m, i) => {
    if (Math.abs(m - center) < Math.abs(mids[to] - center)) to = i;
  });
  return to;
}

/** 스크롤 영역 가장자리 감지 폭(px)과 한 프레임 이동량(px). */
const EDGE = 40;
const STEP = 8;

/**
 * 목록 줄(li)을 손잡이로 끌어 순서를 바꾼다. 손잡이의 onPointerDown 에 붙인다.
 * 끄는 동안은 transform 으로만 움직이고 놓을 때 onMove 를 한 번 부른다. Esc 면 취소.
 */
export function useRowDrag(onMove: (from: number, to: number) => void) {
  const moveRef = useRef(onMove);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => {
    moveRef.current = onMove;
  });
  useEffect(() => () => stop.current?.(), []);

  return useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const row = e.currentTarget.closest("li");
    const ul = row?.parentElement;
    if (e.button !== 0 || !row || !ul || stop.current) return;
    e.preventDefault(); // 글자 선택 막기
    e.currentTarget.focus();
    const rows = [...ul.children] as HTMLElement[];
    const from = rows.indexOf(row);
    const rects = rows.map((r) => r.getBoundingClientRect());
    const mids = rects.map((r) => r.top + r.height / 2);
    const scroller = ul.closest<HTMLElement>(".ss-sc");
    const scroll0 = scroller?.scrollTop ?? 0;
    const pointerId = e.pointerId;
    const y0 = e.clientY;
    let y = y0;
    let to = from;
    let frame = 0;

    const paint = () => {
      const last = rects.length - 1;
      const raw = y - y0 + (scroller?.scrollTop ?? 0) - scroll0;
      // 목록 밖으로는 나가지 않는다
      const dy = Math.max(rects[0].top - rects[from].top, Math.min(rects[last].bottom - rects[from].bottom, raw));
      to = dropIndex(mids, mids[from] + dy);
      rows.forEach((r, i) => {
        const shift = i === from ? dy : i > from && i <= to ? -rects[from].height : i < from && i >= to ? rects[from].height : 0;
        r.style.transform = shift ? `translateY(${shift}px)` : "";
      });
    };
    const tick = () => {
      if (scroller) {
        const v = scroller.getBoundingClientRect();
        const d = y < v.top + EDGE ? -STEP : y > v.bottom - EDGE ? STEP : 0;
        if (d && y !== y0) {
          const before = scroller.scrollTop;
          scroller.scrollTop += d;
          if (scroller.scrollTop !== before) paint();
        }
      }
      frame = requestAnimationFrame(tick);
    };
    const end = (commit: boolean) => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("keydown", onKey, true);
      stop.current = null;
      ul.classList.remove("dragging");
      row.classList.remove("drag");
      for (const r of rows) r.style.transform = "";
      // 끄는 사이에 목록이 바뀌었으면(다시 불러오기) 옮기지 않는다
      const same = ul.children.length === rows.length && rows.every((r, i) => ul.children[i] === r);
      if (commit && same && to !== from) moveRef.current(from, to);
    };
    const onPointerMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      // 창 밖에서 버튼을 떼어 pointerup 을 못 받은 경우
      if (ev.buttons === 0) return end(false);
      y = ev.clientY;
      paint();
    };
    const onUp = (ev: PointerEvent) => ev.pointerId === pointerId && end(true);
    const onCancel = (ev: PointerEvent) => ev.pointerId === pointerId && end(false);
    const onBlur = () => end(false);
    const onKey = (ev: KeyboardEvent) => {
      // 끄는 동안 다른 키는 막고, Esc 는 시트를 닫지 않고 끌기만 취소한다
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key === "Escape") end(false);
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", onBlur);
    window.addEventListener("keydown", onKey, true);
    ul.classList.add("dragging");
    row.classList.add("drag");
    stop.current = () => end(false);
    frame = requestAnimationFrame(tick);
  }, []);
}
