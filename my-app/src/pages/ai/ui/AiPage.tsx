import { useTranslation } from "@/shared/lib/i18n";
import { useFeatureSource } from "@/shared/lib/serverFeatures";
import { ShellPage } from "@/widgets/app-shell";
import { AiHome } from "@/widgets/ai-assistant";
import { AiWorkspace } from "@/widgets/ai-workspace";

/**
 * AI 탭 화면.
 * - 데모(`?demo=true`): 정해진 대본의 AiHome(시안 모양, 서버 호출 없음).
 * - 실제 모드: 서버 AI(대화 SSE, 제안 적용·되돌리기, 사용량, 추천) — AiWorkspace.
 * - 서버에 AI 가 없으면 이 탭은 셸이 숨기므로 안내만 보인다.
 */
export function AiPage() {
  const { t } = useTranslation();
  const source = useFeatureSource("ai");
  return (
    <ShellPage toolbar={<h1 className="sh-title">{t("shell.tab.ai")}</h1>}>
      {source === "demo" ? <AiHome /> : source === "live" ? <AiWorkspace /> : <p className="sh-placeholder">{t("shell.ai.placeholder")}</p>}
    </ShellPage>
  );
}
