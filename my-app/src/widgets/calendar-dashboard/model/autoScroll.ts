/**
 * 끌기 중 가장자리 자동 스크롤. 포인터가 시간 칸 스크롤 영역의 위·아래 가장자리에 가까워지거나
 * 영역 밖으로 나가면 그쪽으로 스크롤한다(밖으로 멀리 나갈수록 빠르게).
 *
 * - 스크롤 영역: 캘린더 주간·일간·월간(.cal-scroll), 오른쪽 패널 시간표(.cal-d1).
 * - 위에 붙어 있는(sticky) 날짜 머리·요일 줄은 가리므로 그 아래부터를 보이는 영역으로 친다.
 */

const SCROLLERS = ".cal-scroll, .cal-d1";
/** 위에 붙어 있는 머리(주간 날짜 머리+종일 줄, 월간 요일 줄, 패널 시간표 종일 줄). */
const STICKY_HEAD = ".cal-wtop, .cal-mo-h, .cal-d1-ad";
/** 가장자리 감지 폭(px). */
const EDGE = 40;
/** 한 프레임 최대 스크롤(px). */
const MAX_STEP = 22;

export function scrollerOf(el: Element | null): HTMLElement | null {
  return el?.closest<HTMLElement>(SCROLLERS) ?? null;
}

export function scrollerAt(x: number, y: number): HTMLElement | null {
  return scrollerOf(document.elementFromPoint(x, y));
}

/** 머리를 뺀, 실제로 시간 칸이 보이는 영역. */
export function viewRect(el: HTMLElement): { top: number; bottom: number; left: number; right: number } {
  const r = el.getBoundingClientRect();
  const head = el.querySelector<HTMLElement>(STICKY_HEAD);
  return { top: r.top + (head?.offsetHeight ?? 0), bottom: r.bottom, left: r.left, right: r.right };
}

/** 가장자리에서 얼마나 깊이 들어왔는지(0~1.5)를 한 프레임 이동량으로. */
function step(depth: number): number {
  const k = Math.min(1.5, depth / EDGE);
  return Math.ceil(2 + (MAX_STEP - 2) * (k / 1.5));
}

/**
 * 지금 포인터 위치에서 이 프레임에 스크롤할 양(세로, px). 0이면 멈춤.
 * 포인터가 스크롤 영역 가로 범위 밖(옆 패널 등)이면 스크롤하지 않는다.
 */
export function edgeDelta(el: HTMLElement, x: number, y: number): number {
  const v = viewRect(el);
  if (x < v.left || x > v.right) return 0;
  const up = v.top + EDGE - y;
  if (up > 0 && el.scrollTop > 0) return -step(up);
  const down = y - (v.bottom - EDGE);
  if (down > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return step(down);
  return 0;
}
