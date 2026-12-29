import type { TranslateFn } from "@/shared/lib/i18n";
import type { Period } from "./useRetroTemplates";

/**
 * 템플릿을 고르지 않았을 때 서버가 쓰는 구성(ARCHIVE-BE prompt_builder 의 기본 섹션)과 같은 제목.
 * 카드에 보여 주고, 복제하면 고칠 수 있는 템플릿이 된다.
 */
export const defaultRecapMarkdown = (t: TranslateFn, per: Exclude<Period, "day">): string =>
  `${([1, 2, 3] as const).map((n) => `## ${t(`settingsSheet.recap.${per}.${n}`)}`).join("\n\n")}\n`;
