import { useEffect, useRef } from "react";
import { useTranslation } from "@/shared/lib/i18n";
import { MarkdownView } from "../MarkdownView";

export interface SheetContent {
  /** 작은 머리: 10월 30일 금요일, 1주차 9/28 – 10/4 */
  kicker: string;
  title: string;
  markdown: string;
  /** 그날 끝낸 일(일간 회고를 열었을 때). */
  tasks: string[];
}

/** 아래에서 올라오는 읽기 전용 회고. 닫으면 눌렀던 곳으로 초점이 돌아간다. */
export function RecapSheet({ content, onClose }: { content: SheetContent; onClose: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => from?.focus?.();
  }, []);
  return (
    <div
      className="rcp-shw"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="rcp-sheet" ref={ref} tabIndex={-1} role="region" aria-label={content.title}>
        <button type="button" className="cl" onClick={onClose}>
          {t("retro.rc.close")}
        </button>
        <p className="kk">{content.kicker}</p>
        <h2>{content.title}</h2>
        <MarkdownView markdown={content.markdown} className="rcp-md" />
        {content.tasks.length ? (
          <div className="rcp-md">
            <h2>{t("retro.rc.statDone")}</h2>
            <ul>
              {content.tasks.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
