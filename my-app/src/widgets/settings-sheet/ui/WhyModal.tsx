import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "@/shared/lib/i18n";
import { Btn } from "./controls";

/** "자세히" 가운데 창(시안 경고 자세히 4번): 무엇이 안 되나, 고치는 단계 셋, 나중에 / 할 일. */
export function WhyModal({ icon, title, copy: p, act, onClose, onAct }: { icon: ReactNode; title: string; copy: "gh" | "cal" | "chat"; act: string; onClose: () => void; onAct: () => void }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>(".sx-b.p")?.focus();
  }, []);
  return (
    <div
      className="sxwh-scrim c"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
        if (e.key === "Tab") {
          // 창 안에서만 돈다
          const f = [...(box.current?.querySelectorAll<HTMLElement>("button") ?? [])];
          if (!f.length) return;
          const i = f.indexOf(document.activeElement as HTMLElement);
          if (e.shiftKey && i <= 0) {
            e.preventDefault();
            f[f.length - 1].focus();
          } else if (!e.shiftKey && i === f.length - 1) {
            e.preventDefault();
            f[0].focus();
          }
        }
      }}
    >
      <div ref={box} className="sxwh-md" role="dialog" aria-modal="true" aria-labelledby="sxwh-t">
        <header>
          <span className="sxl-i">{icon}</span>
          <b id="sxwh-t">{title}</b>
        </header>
        <p className="sxwh-lead">{t(`settingsSheet.link.${p}.what`)}</p>
        <ol className="sxwh-steps">
          {([1, 2, 3] as const).map((n) => (
            <li key={n}>
              <span>{n}</span>
              {t(`settingsSheet.link.${p}.s${n}`)}
            </li>
          ))}
        </ol>
        <footer>
          <Btn onClick={onClose}>{t("settingsSheet.link.later")}</Btn>
          <Btn kind="p" onClick={onAct}>
            {act}
          </Btn>
        </footer>
      </div>
    </div>
  );
}
