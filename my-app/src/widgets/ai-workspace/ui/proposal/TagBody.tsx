import type { AiProposalItem } from "@/entities/ai/model/types";
import { useTranslation } from "@/shared/lib/i18n";
import { numOf, strOf } from "../../model/proposal";
import { PlainText } from "../PlainText";
import { Change, ItemRow, type BodyProps } from "./parts";

const Tag = ({ name }: { name: string }) => (
  <>
    #<PlainText text={name} inline />
  </>
);
const nameOf = (o: AiProposalItem["after"], item: AiProposalItem) => strOf(o, "name") ?? item.title;

/** 태그 바꾸기·합치기: "#이전 → #이후 · 할 일 N개". */
export function TagRenameBody(props: BodyProps) {
  const { t } = useTranslation();
  return (
    <ul className="pr-its">
      {props.proposal.items.map((i) => (
        <ItemRow
          key={i.key}
          item={i}
          body={props}
          title={
            <p className="pr-line">
              <Change from={<Tag name={nameOf(i.before, i)} />} to={<Tag name={nameOf(i.after, i)} />} />
              <span className="pr-meta"> · {t("ai.proposal.tag.count", { n: numOf(i.before, "count") ?? 0 })}</span>
            </p>
          }
        >
          {i.after?.["merge"] === true ? <p className="pr-warn">{t("ai.proposal.tag.merge")}</p> : null}
        </ItemRow>
      ))}
    </ul>
  );
}

/** 모든 할 일에서 태그 빼기. */
export function TagDeleteBody(props: BodyProps) {
  const { t } = useTranslation();
  return (
    <>
      <ul className="pr-its">
        {props.proposal.items.map((i) => {
          const n = numOf(i.before, "count") ?? 0;
          return (
            <ItemRow
              key={i.key}
              item={i}
              body={props}
              title={
                <p className="pr-line">
                  <span className="pr-to">
                    <Tag name={nameOf(i.before, i)} />
                  </span>
                  <span className="pr-meta"> · {n > 0 ? t("ai.proposal.tag.leaves", { n }) : t("ai.proposal.tag.unused")}</span>
                </p>
              }
            />
          );
        })}
      </ul>
      {props.proposal.status === "pending" ? <p className="pr-note">{t("ai.proposal.tag.kept")}</p> : null}
    </>
  );
}
