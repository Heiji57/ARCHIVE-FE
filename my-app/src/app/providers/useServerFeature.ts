import { USE_API } from "@/shared/api";
import { useArchiveApp } from "@/app/providers/useArchiveApp";

/**
 * 서버에만 있는 기능(휴지통·내보내기·사용자 캘린더·태그 관리·AI 등)을 쓸 수 있는지.
 * mock 모드(VITE_USE_API=false)와 데모(?demo=true)에서는 false — 화면은 안내만 보여 준다.
 */
export function useServerFeature(): boolean {
  const { isDemo } = useArchiveApp();
  return USE_API && !isDemo;
}
