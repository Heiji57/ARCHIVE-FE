import type { IntegrationKey } from "../../../shared/lib/i18n/integrationKeys";

/**
 * 이용약관·개인정보 처리방침의 절 목록 — 회원가입 "자세히 보기" 창(TermsDialog)과
 * 빌드 때 만드는 공개 페이지(/terms, /privacy — vite.config.ts 의 legalPages)가 함께 쓴다.
 *
 * 본문은 locales/integration/{ko,en}.ts 의 terms.* 이고, 각 본문(…body)은 줄마다 목록 한 항목이다.
 * vite.config 에서도 읽으므로 경로 별칭(@/…) 없이 상대 경로로만 가져온다.
 */
export type LegalDoc = "terms" | "privacy";

export const LEGAL_SECTIONS: Record<LegalDoc, Array<[IntegrationKey, IntegrationKey]>> = {
  terms: [
    ["terms.t1.title", "terms.t1.body"],
    ["terms.t2.title", "terms.t2.body"],
    ["terms.t3.title", "terms.t3.body"],
    ["terms.t4.title", "terms.t4.body"],
    ["terms.t5.title", "terms.t5.body"],
    ["terms.t6.title", "terms.t6.body"],
    ["terms.t7.title", "terms.t7.body"],
  ],
  privacy: [
    ["terms.p1.title", "terms.p1.body"],
    ["terms.p2.title", "terms.p2.body"],
    ["terms.p3.title", "terms.p3.body"],
    ["terms.p4.title", "terms.p4.body"],
    ["terms.p5.title", "terms.p5.body"],
    ["terms.p6.title", "terms.p6.body"],
    ["terms.p7.title", "terms.p7.body"],
    ["terms.p9.title", "terms.p9.body"],
  ],
};

/** 문의처가 있을 때만 개인정보 처리방침 끝에 붙는 절. */
export const LEGAL_CONTACT_SECTION: [IntegrationKey, IntegrationKey] = [
  "terms.p8.title",
  "terms.p8.body",
];
