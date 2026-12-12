import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useTranslation, type TranslationKey } from "@/shared/lib/i18n";

/**
 * 회원가입의 "자세히 보기" — 이용약관과 개인정보 처리방침.
 *
 * 내용은 백엔드가 실제로 저장·처리하는 정보(테이블·OAuth 권한·보관 작업·외부 업체)를 기준으로 쓴다.
 * 수집 항목이나 보관 기간이 바뀌면 locales/integration/{ko,en}.ts 의 terms.* 도 함께 고친다.
 * 각 본문(…body)은 줄마다 목록 한 항목이다.
 */
type Tab = "terms" | "privacy";

const SECTIONS: Record<Tab, Array<[TranslationKey, TranslationKey]>> = {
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
  ],
};

/** 개인정보 문의처. 운영 빌드 env(VITE_PRIVACY_CONTACT)에 있을 때만 "문의" 항목을 보인다. */
const PRIVACY_CONTACT = (import.meta.env.VITE_PRIVACY_CONTACT as string | undefined)?.trim() ?? "";

export interface TermsDialogProps {
  open: boolean;
  onClose: () => void;
}

export function TermsDialog({ open, onClose }: TermsDialogProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>("terms");
  const titleId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  // 탭을 바꾸면 본문을 맨 위부터 보여 준다.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  if (!open) return null;

  const sections = [...SECTIONS[tab]];
  if (tab === "privacy" && PRIVACY_CONTACT) sections.push(["terms.p8.title", "terms.p8.body"]);

  return createPortal(
    <div
      className="terms-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="terms-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="terms-head">
          <h2 id={titleId} className="terms-title">
            {t("terms.title")}
          </h2>
          <button
            ref={closeRef}
            type="button"
            className="terms-close"
            onClick={onClose}
            aria-label={t("terms.close")}
          >
            <X size={18} />
          </button>
        </div>

        <div className="terms-tabs" role="tablist">
          {(["terms", "privacy"] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`terms-tab${tab === id ? " is-active" : ""}`}
              onClick={() => setTab(id)}
            >
              {t(id === "terms" ? "terms.tab.terms" : "terms.tab.privacy")}
            </button>
          ))}
        </div>

        <div ref={bodyRef} className="terms-body" role="tabpanel">
          {sections.map(([titleKey, bodyKey], i) => (
            <section key={titleKey} className="terms-section">
              <h3 className="terms-section-title">
                {i + 1}. {t(titleKey)}
              </h3>
              <ul className="terms-list">
                {t(bodyKey, { contact: PRIVACY_CONTACT })
                  .split("\n")
                  .map((line) => (
                    <li key={line}>{line}</li>
                  ))}
              </ul>
            </section>
          ))}
          <p className="terms-effective">{t("terms.effective")}</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
