import { useTranslation } from "@/shared/lib/i18n";
import { useFeatureSource } from "@/shared/lib/serverFeatures";
import { ShellPage, useShell } from "@/widgets/app-shell";
import { AiHome } from "@/widgets/ai-assistant";
import { AiWorkspace } from "@/widgets/ai-workspace";

/**
 * AI 탭 화면(시안 d-ai.html).
 * - 데모(`?demo=true`): 정해진 대본의 AiHome(서버 호출 없음).
 * - 실제 모드: 서버 AI(대화 SSE, 제안 적용·되돌리기, 사용량) — AiWorkspace. 대화 목록은 사이드바에 그린다.
 * - 서버에 AI 가 없으면 이 탭은 셸이 숨기므로 안내만 보인다.
 */
export function AiPage() {
  const { t } = useTranslation();
  const source = useFeatureSource("ai");
  const { navigate } = useShell();
  if (source === "live") return <AiWorkspace frame={ShellPage} onShowRetros={() => navigate("retrospectives")} />;
  return (
    <ShellPage toolbar={<h1 className="sh-title">{t("shell.tab.ai")}</h1>}>
      {source === "demo" ? <AiHome /> : <p className="sh-placeholder">{t("shell.ai.placeholder")}</p>}
    </ShellPage>
  );
}
