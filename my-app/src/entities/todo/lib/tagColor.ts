import { useCallback } from "react";
import { PALETTE, paletteColor } from "@/shared/lib/palette";
import { useUserColors } from "@/shared/lib/userColors";

export { paletteColor };

/**
 * 태그는 자유 문자열이므로 색상은 고정 매핑이 아니라 태그명 해시 → 팔레트로
 * 결정적(deterministic)으로 배정한다. 같은 태그는 항상 같은 색을 받는다.
 * 팔레트는 다크 테마에 어울리는 절제된 색조로 구성(차트 한정 다색 허용).
 */
const TAG_PALETTE = PALETTE;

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

/**
 * 화면용 태그 색 함수 — 서버에 지정한 색(설정 > 태그)이 있으면 그것, 없으면 이름 해시 색.
 * 태그 점·칩·대시보드 분포가 모두 이 훅을 쓴다.
 */
export function useTagColor(): (tag: string) => string {
  const { tags } = useUserColors();
  return useCallback((tag: string) => tagColor(tag, tags[tag]), [tags]);
}
