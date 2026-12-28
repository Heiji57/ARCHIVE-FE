/** 제안 종류별 본문이 같이 쓰는 조각. AI 가 쓴 글은 제목은 PlainText, 본문은 BasicMarkdown 으로만. */
import { useState, type ReactNode } from "react";
import type { AiProposal, AiProposalItem } from "@/entities/ai/model/types";
import { useTranslation } from "@/shared/lib/i18n";
import { isOff } from "../../model/proposal";
import { BasicMarkdown } from "../BasicMarkdown";
import { PlainText } from "../PlainText";

export interface BodyProps {
  proposal: AiProposal;
  /** 고른 항목 key. 확인 전에만 뜻이 있다. */
  selected: Set<string>;
  /** 항목을 넣고 뺄 수 있는지(확인 전 + 여러 개). */
  toggleable: boolean;
  busy: boolean;
  onToggle: (key: string) => void;
  /** 빗금이 옆자리(좁음). */
  compact: boolean;
}

/** 넣기/빼기 버튼. 좁은 곳에서는 글자 대신 동그란 체크로 보인다(proposal.css). */
export function PickButton({ item, body }: { item: { key: string; title: string }; body: BodyProps }) {
  const { t } = useTranslation();
  if (!body.toggleable) return null;
  const on = body.selected.has(item.key);
  return (
    <button
      type="button"
      className="sl-tg"
      aria-pressed={on}
      disabled={body.busy}
      aria-label={t(on ? "ai.result.toggle.exclude" : "ai.result.toggle.include", { title: item.title })}
      onClick={() => body.onToggle(item.key)}
    >
      {/* 지우거나 바꾸는 항목에 "넣음"은 반대로 읽힌다 */}
      <span>{on ? t(body.proposal.kind === "add" ? "ai.result.in" : "ai.proposal.picked") : t("ai.result.out")}</span>
    </button>
  );
}


/** 항목 한 줄: 제목, 내용, 넣음/뺌. */
export function ItemRow({
  item,
  body,
  title,
  children,
}: {
  item: AiProposalItem;
  body: BodyProps;
  /** 제목 자리. 없으면 항목 제목. */
  title?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="pr-it" data-off={isOff(item.key, body) ? "" : undefined}>
      <div className="pr-it-b">
        {title ?? <PlainText text={item.title} className="pr-it-t" />}
        {children}
      </div>
      <PickButton item={item} body={body} />
    </li>
  );
}

/** 긴 글은 몇 줄만 보이고 펼친다. 폭을 모르므로 길이로 어림한다. */
export function Clamp({ text, lines }: { text: string; lines: number }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const long = text.split("\n").length > lines || text.length > lines * 40;
  return (
    <div className="pr-text">
      <div className={long && !open ? "pr-clamp" : undefined} style={{ "--lines": lines } as React.CSSProperties}>
        {/* 접었을 때는 빈 줄을 빼서 같은 줄 수에 더 보인다 */}
        <BasicMarkdown text={long && !open ? text.replace(/\n\s*\n/g, "\n") : text} />
      </div>
      {long ? (
        <button type="button" className="pr-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {t(open ? "ai.proposal.collapse" : "ai.proposal.expand")}
        </button>
      ) : null}
    </div>
  );
}

/** 접어 둔 글(지금 요약, 큰 글의 이전/이후). raw 는 비교용 — 바뀐 기호까지 보이게 쓴 글 그대로. */
export function Fold({ label, text, raw }: { label: string; text: string; raw?: boolean }) {
  return (
    <details className="pr-fold">
      <summary>{label}</summary>
      {raw ? <PlainText text={text} /> : <BasicMarkdown text={text} />}
    </details>
  );
}

/** 이전 → 이후. */
export function Change({ from, to }: { from: ReactNode; to: ReactNode }) {
  const { t } = useTranslation();
  return (
    <span className="pr-ch">
      <span className="sr">{t("ai.proposal.from")} </span>
      <span className="pr-from">{from}</span>
      <span aria-hidden="true"> → </span>
      <span className="sr"> {t("ai.proposal.to")} </span>
      <span className="pr-to">{to}</span>
    </span>
  );
}
