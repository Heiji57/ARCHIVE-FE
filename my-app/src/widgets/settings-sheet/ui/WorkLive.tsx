import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { Plus } from "lucide-react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useUserCalendarActions, useUserCalendars } from "@/widgets/calendar-dashboard";
import { apiDeleteTag, apiErrorMessageKey, apiListTags, apiReorderTags, apiUpdateTag, isApiError } from "@/shared/api";
import type { TagInfo } from "@/entities/todo/model/types";
import { useTranslation } from "@/shared/lib/i18n";
import { useUserColors } from "@/shared/lib/userColors";
import { ICON_STROKE } from "@/shared/ui/icons";
import { useToast } from "../model/useToast";
import { Btn, IconBtn } from "./controls";
import { ListLine } from "./Row";

const COLORS = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"] as const;
const sw = (c: string): CSSProperties => ({ ["--sw" as string]: `var(--cal-${c})`, background: `var(--cal-${c})` });

function Swatches({ value, onPick, label }: { value: string | null; onPick: (c: (typeof COLORS)[number]) => void; label: string }) {
  return (
    <span className="sx-tr" role="radiogroup" aria-label={label}>
      {COLORS.map((c, i) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c === value}
          aria-label={`${label} ${i + 1}`}
          className="sx-sw"
          style={{ ...sw(c), outline: c === value ? "2px solid var(--ag-focus)" : undefined }}
          onClick={() => onPick(c)}
        />
      ))}
    </span>
  );
}

/** 사용자 캘린더(실제 모드: GET/POST/PATCH/DELETE /calendars). 기본 캘린더는 이름을 바꾸거나 지울 수 없다. */
export function CalendarsLive() {
  const { t } = useTranslation();
  const { calendars } = useUserCalendars();
  const actions = useUserCalendarActions();
  const { state } = useArchiveApp();
  const [name, setName] = useState("");
  const count = (id: string, isDefault: boolean) =>
    state.todos.filter((x) => (x.calendarId ?? null) === id || (isDefault && !x.calendarId)).length;
  return (
    <div>
      <ul className="sx-list">
        {calendars.map((c) => (
          <ListLine
            key={c.id}
            icon={<span className="sx-sw" style={sw(c.color)} />}
            title={
              c.isDefault ? (
                <>
                  {c.name}
                  <span className="sxw-tag">{t("settingsSheet.work.calDefault")}</span>
                </>
              ) : (
                <input
                  className="sx-in"
                  defaultValue={c.name}
                  maxLength={50}
                  aria-label={t("calendars.name")}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v && v !== c.name) void actions.update(c.id, { name: v });
                    else e.target.value = c.name;
                  }}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                />
              )
            }
            desc={t("settingsSheet.work.count", { n: count(c.id, c.isDefault) })}
          >
            <span className="sx-tr">
              <Swatches value={c.color} label={t("calendars.color")} onPick={(col) => void actions.update(c.id, { color: col })} />
              <Btn kind="q" onClick={() => void actions.update(c.id, { pushToGoogle: !c.pushToGoogle })}>
                {t("calendars.pushToGoogle")} {t(c.pushToGoogle ? "settingsSheet.on" : "settingsSheet.off")}
              </Btn>
              {!c.isDefault ? (
                <Btn kind="danger" onClick={() => void actions.remove(c.id)}>
                  {t("cal.cm.delete")}
                </Btn>
              ) : null}
            </span>
          </ListLine>
        ))}
      </ul>
      <form
        className="sx-tr"
        onSubmit={(e) => {
          e.preventDefault();
          const v = name.trim();
          if (v) void actions.add(v).then(() => setName(""));
        }}
      >
        <input className="sx-in" value={name} maxLength={50} placeholder={t("calendars.addPlaceholder")} aria-label={t("calendars.addPlaceholder")} onChange={(e) => setName(e.target.value)} />
        <Btn kind="q" disabled={!name.trim()} type="submit">
          <Plus size={16} strokeWidth={ICON_STROKE} aria-hidden="true" />
          {t("settingsSheet.work.newCal")}
        </Btn>
      </form>
    </div>
  );
}

/** 태그(실제 모드: GET /todos/tags, PATCH·DELETE /todos/tags/{name}, PUT /todos/tags/order). */
export function TagsLive() {
  const { t } = useTranslation();
  const toast = useToast();
  const colors = useUserColors();
  const { applyTagChange } = useArchiveApp();
  const [items, setItems] = useState<TagInfo[] | null>(null);
  const fail = useCallback(
    (e: unknown) => {
      const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
      toast(key ? t(key) : t("auth.error.network"), "warning");
    },
    [t, toast],
  );
  const load = useCallback(() => {
    apiListTags().then(setItems).catch(fail);
  }, [fail]);
  useEffect(load, [load]);
  const run = async (fn: () => Promise<unknown>, after?: () => void) => {
    try {
      await fn();
      after?.();
      load();
      colors.refresh();
    } catch (e) {
      fail(e);
    }
  };
  const move = (i: number, d: number) => {
    if (!items) return;
    const next = [...items];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
    void run(() => apiReorderTags(next.map((x) => x.name)));
  };
  return (
    <div>
      {items === null ? <p className="sx-val">{t("settingsSheet.loading")}</p> : null}
      {items?.length === 0 ? <p className="sx-val">{t("common.empty")}</p> : null}
      <ul className="sx-list">
        {items?.map((g, i) => (
          <ListLine
            key={g.name}
            icon={<span className="sxw-hash">#</span>}
            title={
              <input
                className="sx-in"
                defaultValue={g.name}
                maxLength={20}
                aria-label={t("tags.name")}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v && v !== g.name) void run(() => apiUpdateTag(g.name, { name: v }), () => applyTagChange(g.name, v));
                  else e.target.value = g.name;
                }}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
            }
            desc={t("settingsSheet.work.count", { n: g.count })}
          >
            <span className="sx-tr">
              <Swatches value={g.color} label={t("calendars.color")} onPick={(col) => void run(() => apiUpdateTag(g.name, { color: col }))} />
              <IconBtn label={t("tags.moveUp")} disabled={i === 0} onClick={() => move(i, -1)}>
                ↑
              </IconBtn>
              <IconBtn label={t("tags.moveDown")} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                ↓
              </IconBtn>
              <Btn kind="danger" onClick={() => void run(() => apiDeleteTag(g.name), () => applyTagChange(g.name, null))}>
                {t("cal.cm.delete")}
              </Btn>
            </span>
          </ListLine>
        ))}
      </ul>
    </div>
  );
}
