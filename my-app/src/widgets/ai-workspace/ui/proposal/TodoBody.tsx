import type { AiProposalItem } from "@/entities/ai/model/types";
import { useTranslation, type TranslationKey } from "@/shared/lib/i18n";
import { strOf, tagChange } from "../../model/proposal";
import { fmtMin, toMinutes } from "../../model/slots";
import { PlainText } from "../PlainText";
import { useRetroLabel } from "../useRetroLabel";
import { Change, ItemRow, type BodyProps } from "./parts";

const STATUS: Record<string, TranslationKey> = {
  "not-start": "cal.status.notStart",
  "in-progress": "cal.status.inProgress",
  done: "cal.status.done",
};

const toGoogle = (i: AiProposalItem) => i.effects.includes("google_calendar");

/** 날짜가 없어 끼워 넣을 자리를 모르는 추가·옮기기. 보통은 SlotList 가 그린다. */
export function TodoPlainBody(props: BodyProps) {
  const { t } = useTranslation();
  return (
    <ul className="pr-its">
      {props.proposal.items.map((i) => {
        const start = toMinutes(strOf(i.after, "start_time"));
        return (
          <ItemRow key={i.key} item={i} body={props}>
            {start !== null ? <p className="pr-meta">{fmtMin(start)}</p> : null}
            {i.clash.length > 0 ? <p className="pr-warn">{t("ai.proposal.clash", { n: i.clash.length })}</p> : null}
            {props.proposal.status === "pending" && toGoogle(i) ? <p className="pr-meta">{t("ai.proposal.google.update")}</p> : null}
          </ItemRow>
        );
      })}
    </ul>
  );
}

/** 할 일 바꾸기: 바뀌는 값만 "이전 → 이후". 태그는 뺀 것·더한 것. */
export function TodoUpdateBody(props: BodyProps) {
  const { t } = useTranslation();
  const label = useRetroLabel();
  const none = t("ai.proposal.none");
  const show = (key: string, v: unknown) => {
    if (typeof v !== "string" || !v) return none;
    if (key === "due_date_key") return label.day(v);
    if (key === "status") return STATUS[v] ? t(STATUS[v]) : v;
    return <PlainText text={v} inline />;
  };
  const FIELDS = [
    ["title", "ai.proposal.field.title"],
    ["status", "ai.proposal.field.status"],
    ["due_date_key", "ai.proposal.field.due"],
  ] as const;
  const has = (i: AiProposalItem, k: string) => (i.after && k in i.after) || (i.before && k in i.before);
  return (
    <ul className="pr-its">
      {props.proposal.items.map((i) => {
        const tags = has(i, "tags") ? tagChange(i.before?.["tags"], i.after?.["tags"]) : null;
        return (
          <ItemRow key={i.key} item={i} body={props}>
            <dl className="pr-fields">
              {FIELDS.filter(([k]) => has(i, k)).map(([k, name]) => (
                <div key={k}>
                  <dt>{t(name)}</dt>
                  <dd>
                    <Change from={show(k, i.before?.[k])} to={show(k, i.after?.[k])} />
                  </dd>
                </div>
              ))}
              {tags ? (
                <div>
                  <dt>{t("ai.proposal.field.tags")}</dt>
                  <dd className="pr-tags">
                    {tags.removed.map((x) => (
                      <span key={`-${x}`} className="pr-tag" data-t="del">
                        <span className="sr">{t("ai.proposal.tag.removed")} </span>
                        <span aria-hidden="true">− </span>#<PlainText text={x} inline />
                      </span>
                    ))}
                    {tags.added.map((x) => (
                      <span key={`+${x}`} className="pr-tag" data-t="add">
                        <span className="sr">{t("ai.proposal.tag.added")} </span>
                        <span aria-hidden="true">+ </span>#<PlainText text={x} inline />
                      </span>
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>
            {props.proposal.status === "pending" && toGoogle(i) ? <p className="pr-meta">{t("ai.proposal.google.update")}</p> : null}
          </ItemRow>
        );
      })}
    </ul>
  );
}

/** 할 일 지우기(휴지통으로). */
export function TodoDeleteBody(props: BodyProps) {
  const { t } = useTranslation();
  const pending = props.proposal.status === "pending";
  const label = useRetroLabel();
  return (
    <>
      <ul className="pr-its">
        {props.proposal.items.map((i) => {
          const date = strOf(i.before, "date_key");
          const status = strOf(i.before, "status");
          return (
            <ItemRow key={i.key} item={i} body={props}>
              <p className="pr-meta">
                {[date ? label.day(date) : null, status ? (STATUS[status] ? t(STATUS[status]) : status) : null].filter(Boolean).join(" · ")}
              </p>
              {pending && toGoogle(i) ? <p className="pr-warn">{t("ai.proposal.google.delete")}</p> : null}
            </ItemRow>
          );
        })}
      </ul>
      {pending ? <p className="pr-note">{t("ai.proposal.trashNote")}</p> : null}
    </>
  );
}
