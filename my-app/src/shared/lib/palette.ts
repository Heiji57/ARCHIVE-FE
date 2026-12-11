/**
 * 사용자 색 팔레트 — 태그·사용자 캘린더 색 코드 c1~c8 (api.yaml) 와
 * 이름 해시 색이 같은 팔레트를 쓴다. 다크 테마에 어울리는 절제된 색조.
 */
export const PALETTE = [
  "#5e6ad2", // lavender-blue (primary accent)
  "#27a644", // green
  "#3fb0c4", // teal
  "#9a6ad2", // purple
  "#d9a23a", // amber
  "#d0563f", // terracotta
  "#5f8fd0", // steel blue
  "#c45f9a", // muted magenta
];

/** 팔레트 코드 c1~c8 → 색. 알 수 없는 값이면 null. */
export function paletteColor(code: string | null | undefined): string | null {
  const m = code ? /^c([1-8])$/.exec(code) : null;
  return m ? PALETTE[Number(m[1]) - 1] : null;
}
