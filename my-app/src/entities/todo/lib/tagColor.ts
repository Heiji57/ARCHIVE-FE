/**
 * 태그는 자유 문자열이므로 색상은 고정 매핑이 아니라 태그명 해시 → 팔레트로
 * 결정적(deterministic)으로 배정한다. 같은 태그는 항상 같은 색을 받는다.
 * 팔레트는 다크 테마에 어울리는 절제된 색조로 구성(차트 한정 다색 허용).
 */
const TAG_PALETTE = [
  "#5e6ad2", // lavender-blue (primary accent)
  "#27a644", // green
  "#3fb0c4", // teal
  "#9a6ad2", // purple
  "#d9a23a", // amber
  "#d0563f", // terracotta
  "#5f8fd0", // steel blue
  "#c45f9a", // muted magenta
];

/** 팔레트 코드 c1~c8 → 색. 알 수 없는 값이면 null. (태그·사용자 캘린더 색 공용) */
export function paletteColor(code: string | null | undefined): string | null {
  const m = code ? /^c([1-8])$/.exec(code) : null;
  return m ? TAG_PALETTE[Number(m[1]) - 1] : null;
}

/** 태그 색. 서버에 지정 색(c1~c8)이 있으면 그것을, 없으면 이름 해시로 정한다. */
export function tagColor(tag: string, override?: string | null): string {
  const fixed = paletteColor(override);
  if (fixed) return fixed;
  let h = 0;
  for (let i = 0; i < tag.length; i += 1) {
    h = (h * 31 + tag.charCodeAt(i)) >>> 0;
  }
  return TAG_PALETTE[h % TAG_PALETTE.length];
}
