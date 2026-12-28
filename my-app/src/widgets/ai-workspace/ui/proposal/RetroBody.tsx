import { useMemo, useState, type ReactNode } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import type { AiProposalItem } from "@/entities/ai/model/types";
import { fromDateKey } from "@/shared/lib/date";
import { useTranslation } from "@/shared/lib/i18n";
import { cardHead, plainExcerpt } from "@/widgets/retrospective-studio/model/retroList";
import { foldSame, lineDiff } from "../../model/lineDiff";
import { isOff, retroTypeOf, strOf } from "../../model/proposal";
import { BasicMarkdown } from "../BasicMarkdown";
import { PlainText } from "../PlainText";
import { useRetroLabel } from "../useRetroLabel";
import { Change, Clamp, Fold, ItemRow, PickButton, type BodyProps } from "./parts";

const contentOf = (o: AiProposalItem["after"]) => (typeof o?.["content"] === "string" ? (o["content"] as string) : "");

/** 회고 이름("12월 21일 일간 회고"). 제목과 같으면 한 번만 보이게 빈 값. */
function RetroMeta({ item, side }: { item: AiProposalItem; side: "before" | "after" }) {
  const label = useRetroLabel();
  const date = strOf(item[side], "date_key");
  const text = date ? label.retro(date, retroTypeOf(item[side])) : "";
  return text && text !== item.title.trim() ? <p className="pr-meta">{text}</p> : null;
}

/** 회고 탭의 카드와 같은 모양(큰 날짜, 요일, 제목). 빗금이에서 초안·고친 글을 이 모양으로 보인다. */
function RetroSheet({ item, body, children }: { item: AiProposalItem; body: BodyProps; children: ReactNode }) {
  const { locale } = useTranslation();
  const label = useRetroLabel();
  const date = strOf(item.after, "date_key");
  const type = retroTypeOf(item.after);
  const head = date ? cardHead({ retroType: type, dateKey: date }) : null;
  const name = date ? label.retro(date, type) : "";
  return (
    <li className={`rd k-${type}`} data-off={isOff(item.key, body) ? "" : undefined}>
      <div className="rd-h">
        {head?.kind === "day" ? (
          <>
            <b>{head.day}</b>
            <span>{new Intl.DateTimeFormat(locale, { weekday: "long" }).format(fromDateKey(head.dateKey))}</span>
          </>
        ) : head?.kind === "range" ? (
          <b>
            {head.start} ~ {head.end}
          </b>
        ) : null}
        <PickButton item={item} body={body} />
      </div>
      <PlainText text={item.title.trim() || name} className="rd-t" />
      {name && item.title.trim() && item.title.trim() !== name ? <p className="pr-meta">{name}</p> : null}
      {children}
    </li>
  );
}

/** 한글처럼 넓은 글자는 2, 나머지는 1. */
const textWidth = (s: string) => [...s].reduce((n, c) => n + (c > "\u2e80" ? 2 : 1), 0);

/** 접으면 세 줄 맛보기, 펼치면 쓴 글 전부. */
function RetroText({ content }: { content: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const short = plainExcerpt(content, 400);
  // 좁은 패널에서 세 줄을 넘을 수 있으면 펼치기를 둔다 — 저장하기 전에 다 읽을 수 있어야 한다.
  const more = content.trim() !== short || textWidth(short) > 120;
  return (
    <div className="pr-text">
      <div className={open || !more ? undefined : "pr-clamp"} style={{ "--lines": 3 } as React.CSSProperties}>
        {open ? <BasicMarkdown text={content} /> : <PlainText text={short} />}
      </div>
      {more ? (
        <button type="button" className="pr-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {t(open ? "ai.proposal.collapse" : "ai.proposal.expand")}
        </button>
      ) : null}
    </div>
  );
}

/** 회고 초안. */
export function RetroDraftBody(props: BodyProps) {
  if (props.compact)
    return (
      <ul className="rd-l">
        {props.proposal.items.map((i) => (
          <RetroSheet key={i.key} item={i} body={props}>
            <RetroText content={contentOf(i.after)} />
          </RetroSheet>
        ))}
      </ul>
    );
  return (
    <ul className="pr-its">
      {props.proposal.items.map((i) => (
        <ItemRow key={i.key} item={i} body={props}>
          <RetroMeta item={i} side="after" />
          <Clamp text={contentOf(i.after)} lines={14} />
        </ItemRow>
      ))}
    </ul>
  );
}

function Diff({ before, after }: { before: string; after: string }) {
  const { t } = useTranslation();
  const rows = useMemo(() => {
    const d = lineDiff(before, after);
    return d && foldSame(d);
  }, [before, after]);
  // 너무 큰 글은 비교하지 않고 이전·이후를 접어서 보인다.
  if (!rows)
    return (
      <>
        <Fold label={t("ai.proposal.diff.before")} text={before} raw />
        <Fold label={t("ai.proposal.diff.after")} text={after} raw />
      </>
    );
  return (
    <div className="df">
      {rows.map((r, i) =>
        r.type === "skip" ? (
          <p key={i} className="df-skip">
            {t("ai.proposal.diff.same", { n: r.n })}
          </p>
        ) : (
          <div key={i} className="df-l" data-t={r.type}>
            <span aria-hidden="true">{r.type === "add" ? "+" : r.type === "del" ? "−" : ""}</span>
            {r.type !== "same" ? (
              <span className="sr">{t(r.type === "add" ? "ai.proposal.diff.added" : "ai.proposal.diff.removed")} </span>
            ) : null}
            <PlainText text={r.text} inline />
          </div>
        ),
      )}
    </div>
  );
}

/** 회고 고치기: 바뀐 섹션 이름과 줄 단위 비교. */
export function RetroEditBody(props: BodyProps) {
  const { t } = useTranslation();
  const Row = props.compact ? RetroSheet : ItemRow;
  return (
    <ul className={props.compact ? "rd-l" : "pr-its"}>
      {props.proposal.items.map((i) => {
        const raw = i.after?.["sections"];
        const names = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string" && !!x) : [];
        return (
          <Row key={i.key} item={i} body={props}>
            {props.compact ? null : <RetroMeta item={i} side="after" />}
            {names.length > 0 ? (
              <PlainText text={t("ai.proposal.diff.sections", { names: names.join(", ") })} className="pr-meta" />
            ) : null}
            <Diff before={contentOf(i.before)} after={contentOf(i.after)} />
          </Row>
        );
      })}
    </ul>
  );
}

/** 회고 지우기(휴지통으로). 이미 가진 회고에 GitHub 기록이 있으면 그 글은 남는다고 알린다(새로 조회하지 않는다). */
export function RetroDeleteBody(props: BodyProps) {
  const { t } = useTranslation();
  const { state } = useArchiveApp();
  const pending = props.proposal.status === "pending";
  return (
    <>
      <ul className="pr-its">
        {props.proposal.items.map((i) => (
          <ItemRow key={i.key} item={i} body={props}>
            <RetroMeta item={i} side="before" />
            <Clamp text={contentOf(i.before)} lines={3} />
            {pending && state.entries.some((e) => e.id === i.entryId && e.githubPush) ? (
              <p className="pr-meta">{t("ai.proposal.github.kept")}</p>
            ) : null}
          </ItemRow>
        ))}
      </ul>
      {pending ? <p className="pr-note">{t("ai.proposal.trashNote")}</p> : null}
    </>
  );
}

/** GitHub 로 보내기: 저장소와 공개 여부, 보낼 글. */
export function RetroPushBody(props: BodyProps) {
  const { t } = useTranslation();
  return (
    <ul className="pr-its">
      {props.proposal.items.map((i) => {
        const url = props.proposal.applied?.[i.key]?.htmlUrl;
        const isPrivate = i.after?.["private"];
        return (
          <ItemRow key={i.key} item={i} body={props}>
            <RetroMeta item={i} side="before" />
            <dl className="pr-fields">
              <div>
                <dt>{t("ai.proposal.push.repo")}</dt>
                <dd>
                  <PlainText text={strOf(i.after, "repository") ?? ""} inline />
                  {typeof isPrivate === "boolean" ? (
                    <span className={isPrivate ? "pr-meta" : "pr-warn"}>
                      {" "}
                      · {t(isPrivate ? "ai.proposal.push.private" : "ai.proposal.push.public")}
                    </span>
                  ) : null}
                </dd>
              </div>
            </dl>
            <Clamp text={contentOf(i.before)} lines={8} />
            {url ? (
              <a className="pr-link" href={url} target="_blank" rel="noopener noreferrer">
                {t("ai.proposal.github.view")}
              </a>
            ) : null}
          </ItemRow>
        );
      })}
    </ul>
  );
}

/** 회고를 폴더로 옮기기. */
export function FolderMoveBody(props: BodyProps) {
  const { t } = useTranslation();
  const none = t("ai.proposal.folder.none");
  const name = (o: AiProposalItem["after"]) => {
    const n = strOf(o, "folder_name");
    return n ? <PlainText text={n} inline /> : none;
  };
  return (
    <ul className="pr-its">
      {props.proposal.items.map((i) => (
        <ItemRow key={i.key} item={i} body={props}>
          <p className="pr-line">
            <Change from={strOf(i.before, "folder_id") ? name(i.before) : none} to={name(i.after)} />
            {strOf(i.after, "folder_name") && !strOf(i.after, "folder_id") ? (
              <span className="pr-badge">{t("ai.proposal.folder.new")}</span>
            ) : null}
          </p>
        </ItemRow>
      ))}
    </ul>
  );
}
