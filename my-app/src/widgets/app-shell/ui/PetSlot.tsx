import { useEffect } from "react";
import { apiGetAiSettings } from "@/shared/api";
import { useFeatureSource } from "@/shared/lib/serverFeatures";
import { usePetEnabled } from "@/widgets/settings-sheet";
import { PetPopover } from "@/widgets/pet";
import { useShell } from "../model/shellSlots";

/** AI 탭 입력창이 열릴 때 채울 글(빗금이에게 부탁한 말). 한 번 읽으면 지운다. */
const AI_PREFILL_KEY = "archive.aiPrefill";

/**
 * 빗금이(AI 펫) 자리. 셸이 늘 그린다.
 * - AI 가 없으면(`ai` 기능 꺼짐) 숨긴다. 설정 > AI 비서의 "빗금이 보이기"를 끄면 숨긴다.
 * - AI 탭에서는 화면 자체가 비서이므로 숨긴다.
 * - 데모: 정해진 대본으로 대답한다. 실제 모드: 부탁을 AI 탭의 서버 대화로 넘긴다.
 */
export function PetSlot() {
  const source = useFeatureSource("ai");
  const { route, navigate } = useShell();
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

  if (source === "off" || !enabled || route === "ai") return null;
  return (
    <PetPopover
      onAsk={
        source === "live"
          ? (text) => {
              try {
                sessionStorage.setItem(AI_PREFILL_KEY, text);
              } catch {
                /* 저장 못 하면 빈 입력창으로 열린다 */
              }
              navigate("ai");
            }
          : undefined
      }
    />
  );
}
