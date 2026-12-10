/**
 * i18n 집계 모듈 — 키 union 은 keys.ts, 로케일별 사전은 locales/별 파일에 있다.
 * (기존 import 경로를 유지하기 위해 재내보낸다.)
 */
import type { Locale } from "@/app/model/settings";
import type { FullDict } from "./keys";
import { koIntegration } from "./locales/integration/ko";
import { enIntegration } from "./locales/integration/en";
import { ko } from "./locales/ko";
import { en } from "./locales/en";
import { zh } from "./locales/zh";
import { ja } from "./locales/ja";
import { es } from "./locales/es";
import { fr } from "./locales/fr";
import { de } from "./locales/de";
import { pt } from "./locales/pt";
import { it } from "./locales/it";
import { ru } from "./locales/ru";
import { tr } from "./locales/tr";
import { vi } from "./locales/vi";
import { zhTW } from "./locales/zhTW";
import { th } from "./locales/th";
import { id } from "./locales/id";
import { hi } from "./locales/hi";

export type { TranslationKey, Dict, FullDict } from "./keys";

// 연동 추가 키는 ko·en 만 번역돼 있다 — 나머지 로케일은 영어 값으로 채운다.
const withEn = <T extends object>(base: T): T & typeof enIntegration => ({ ...enIntegration, ...base });

export const DICTIONARIES: Record<Locale, FullDict> = {
  ko: { ...ko, ...koIntegration },
  en: { ...en, ...enIntegration },
  zh: withEn(zh),
  ja: withEn(ja),
  es: withEn(es),
  fr: withEn(fr),
  de: withEn(de),
  pt: withEn(pt),
  it: withEn(it),
  ru: withEn(ru),
  tr: withEn(tr),
  vi: withEn(vi),
  "zh-TW": withEn(zhTW),
  th: withEn(th),
  id: withEn(id),
  hi: withEn(hi),
};
