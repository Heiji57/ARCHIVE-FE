import { koIntegration } from "../locales/integration/ko";
import { enIntegration } from "../locales/integration/en";
import { defineI18nModule } from "./types";

/**
 * 백엔드 연동(PR #17, 2026-12-10)으로 추가된 문구 — 에러 코드 안내, 설정·AI·휴지통·내보내기 등.
 * 키 목록은 ../integrationKeys.ts, 값은 ../locales/integration/{ko,en}.ts.
 * 나머지 14개 로케일은 en 값으로 채워진다(registry.ts).
 */
export const integrationI18n = defineI18nModule({ ko: koIntegration, en: enIntegration });
