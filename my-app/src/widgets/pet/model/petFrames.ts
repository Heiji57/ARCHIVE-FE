/**
 * 빗금이(hx10) SVG 경로 — 런타임 라이브러리 없이 손으로 만든 경로.
 * hx10: 가로×세로 48px, 대각선 빗금이 얼굴을 덮고 눈 두 개가 마스크로 뚫림. 얼굴 rx=6, 눈 w=6 h=12.
 */

/** 왼쪽 아래까지 비지 않게 얼굴 폭(48)만큼 앞에서부터 긋는다. */
const hatch = (gap: number) =>
  Array.from({ length: Math.ceil(96 / gap) }, (_, i) => `M${-48 + i * gap} 0l48 48`).join("");

export const HATCH_NORMAL = { gap: 4.5, path: hatch(4.5) };
/** 작은 크기(px < 40)용 — 성긴 빗금. */
export const HATCH_SMALL = { gap: 8, path: hatch(8) };

/** 눈 위치 (hx10: mask 방식) */
export const EYE_LEFT = { x: 13, y: 17, w: 6, h: 12, rx: 1.5 };
export const EYE_RIGHT = { x: 29, y: 17, w: 6, h: 12, rx: 1.5 };
