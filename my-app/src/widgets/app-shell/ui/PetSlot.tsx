import { useEffect } from "react";
import { apiGetAiSettings } from "@/shared/api";
import { useFeatureSource } from "@/shared/lib/serverFeatures";
import { DemoPet } from "@/widgets/pet";
import { usePetEnabled } from "@/widgets/settings-sheet";
import { useShell } from "../model/shellSlots";
import { LivePet } from "./LivePet";

/**
 * 빗금이(AI 펫) 자리. 셸이 늘 그린다.
 * - AI 가 없으면(`ai` 기능 꺼짐) 숨긴다. 설정 > AI 비서의 "빗금이 보이기"를 끄면 숨긴다.
 * - AI 탭에서는 화면 자체가 비서이므로 보이지 않게 한다(그리기는 계속해서 진행 중인 대화를 잃지 않음).
 * - 데모: 정해진 대본으로 대답한다. 실제 모드: 지금 화면에 머문 채 옆자리 패널에서 서버 대화를 한다.
 *   대화는 서버에 저장되므로 AI 탭 대화 목록에도 생기고, "AI 탭에서 보기"로 이어 볼 수 있다.
 */
export function PetSlot() {
  const source = useFeatureSource("ai");
  const { route, petOpen, setPetOpen } = useShell();
  const [enabled, setEnabled] = usePetEnabled();

  // 실제 모드: 서버에 저장된 "빗금이 보이기"를 이 브라우저 값에 맞춘다(다른 기기에서 바꾼 것 반영).
  useEffect(() => {
    if (source !== "live") return;
    let alive = true;
    apiGetAiSettings()
      .then((s) => alive && setEnabled(s.petEnabled))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [source, setEnabled]);

  if (source === "off" || !enabled) return null;
  if (source === "live") return <LivePet hidden={route === "ai"} />;
  if (route === "ai") return null;
  return <DemoPet open={petOpen} onOpenChange={setPetOpen} docked={route !== "retrospectives"} />;
}
