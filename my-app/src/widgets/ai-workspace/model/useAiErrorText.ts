import { apiErrorMessageKey } from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import type { SendFailure } from "./useAiChat";

/** 보내기 실패·차례 오류를 안내 문구로. AI 탭과 빗금이가 같이 쓴다. */
export function useAiErrorText() {
  const { t } = useTranslation();
  const vars = (d?: SendFailure["details"]) => ({ used: d?.used ?? "?", limit: d?.limit ?? "?" });
  return {
    failure: (f: SendFailure) => {
      const key = apiErrorMessageKey(f.code);
      return key ? t(key, vars(f.details)) : t("auth.error.network");
    },
    code: (code: string) => {
      const key = apiErrorMessageKey(code);
      return key ? t(key, vars()) : t("error.INTERNAL_ERROR");
    },
  };
}
