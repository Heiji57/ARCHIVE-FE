import { useMemo } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useTranslation } from "@/shared/lib/i18n";
import { isOff } from "../model/proposal";
import { buildSlotDays, slotItems, toMinutes, type SlotItem } from "../model/slots";
import { PlainText } from "./PlainText";
import { PickButton, type BodyProps } from "./proposal/parts";
import { useSlotText } from "./useSlotText";

/** 빗금이의 일정 제안: 할 일 이름과 "내일 오후 2시부터 1시간" 한 줄씩. 겹치면 알린다. */
export function SlotLines(body: BodyProps) {
  const { t } = useTranslation();
  const { state } = useArchiveApp();
  const { longDay, clock, dur } = useSlotText();
  const { proposal } = body;
  const pending = proposal.status === "pending";
  // 겹침은 확인 전에만 따진다. 적용한 뒤에는 만든 할 일이 자기 자신과 겹쳐 보인다.
  const items = useMemo(
    () =>
      buildSlotDays(slotItems(proposal), pending ? state.todos : []).flatMap((d) =>
        d.lines.flatMap((l) => (l.kind === "new" ? [l.item] : [])),
      ),
    [proposal, pending, state.todos],
  );
  const when = (i: SlotItem) =>
    i.start === null
      ? t("ai.slot.whenAllday", { day: longDay(i.date) })
      : t("ai.slot.when", { day: longDay(i.date), time: clock(i.start), dur: dur(i.end! - i.start) });
  const was = (f: NonNullable<SlotItem["from"]>) => {
    const m = toMinutes(f.time);
    return [f.date ? longDay(f.date) : null, m === null ? null : clock(m)].filter(Boolean).join(" ");
  };

  return (
    <ul className="pr-its">
      {items.map((i) => {
        const off = isOff(i.key, body);
        return (
          <li key={i.key} className="pr-it" data-off={off ? "" : undefined}>
            <div className="pr-it-b">
              <PlainText text={i.title} className="pr-it-t" />
              <p className="pr-meta">{when(i)}</p>
              {i.from && was(i.from) ? <p className="pr-meta">{t("ai.slot.was", { when: was(i.from) })}</p> : null}
              {pending && i.clash && !off ? <p className="pr-warn">{t("ai.slot.clash")}</p> : null}
            </div>
            <PickButton item={i} body={body} />
          </li>
        );
      })}
    </ul>
  );
}
