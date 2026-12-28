import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { GripVertical, Trash2 } from "lucide-react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { calendarColorVar, useUserCalendarActions, useUserCalendars } from "@/widgets/calendar-dashboard";
import { apiDeleteTag, apiErrorMessageKey, apiListTags, apiReorderTags, apiUpdateTag, getSessionEpoch, isApiError } from "@/shared/api";
import { CALENDAR_COLORS, type CalendarColor } from "@/entities/calendar/model/types";
import { tagColor } from "@/entities/todo/lib/tagColor";
import type { TagInfo } from "@/entities/todo/model/types";
import { useTranslation } from "@/shared/lib/i18n";
import { useUserColors } from "@/shared/lib/userColors";
import { ICON_STROKE } from "@/shared/ui/icons";
import { moveItem, useRowDrag } from "../model/rowDrag";
import { useToast } from "../model/useToast";
import { createWriteQueue } from "../model/writeQueue";
import { Btn, IconBtn, MoreMenu, Toggle } from "./controls";

const ico = { size: 15, strokeWidth: ICON_STROKE, "aria-hidden": true } as const;

interface ColorPickProps {
  value: string | null;
  /** 지금 보이는 색(태그는 지정 안 했으면 이름 해시 색) */
  shown: string;
  /** 색 코드 → 실제로 칠해지는 색. 캘린더와 태그의 팔레트가 다르다. */
  swatch: (c: CalendarColor) => string;
  label: string;
  onPick: (c: CalendarColor) => void;
}

/** 색 점 하나. 누르면 여덟 색이 뜬다. */
function ColorPick({ value, shown, swatch, label, onPick }: ColorPickProps) {
  const { t } = useTranslation();
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button")];
    all[(all.indexOf(document.activeElement as HTMLElement) + d + all.length) % all.length].focus();
  };
  return (
    <MoreMenu label={label} trigger={<span className="sxc-dot" style={{ background: shown }} />} menuClassName="sxc-pal">
      <span className="sxc-pal-in" role="none" onKeyDown={onKeyDown}>
        {CALENDAR_COLORS.map((c, i) => (
          <button
            key={c}
            type="button"
            role="menuitemradio"
            aria-checked={c === value}
            aria-label={t("cal.cm.colorN", { n: i + 1 })}
            onClick={(e) => {
              // 고르면 닫히므로 초점을 색 점으로 돌려준다
              e.currentTarget.closest(".sx-mm-w")?.querySelector("button")?.focus();
              onPick(c);
            }}
          >
            <span className="sxc-dot" style={{ background: swatch(c) }} />
          </button>
        ))}
      </span>
    </MoreMenu>
  );
}

/** 글자처럼 보이다가 누르면 고칠 수 있는 이름. 포커스를 잃거나 Enter 면 저장. */
function NameInput({ name, label, maxLength, onRename }: { name: string; label: string; maxLength: number; onRename: (v: string) => void }) {
  return (
    <input
      className="sxc-in"
      defaultValue={name}
      maxLength={maxLength}
      aria-label={label}
      title={name}
      autoComplete="off"
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v && v !== name) onRename(v);
        else e.target.value = name;
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

interface LineProps {
  /** 맨 앞 순서 손잡이 */
  grip?: ReactNode;
  color: ReactNode;
  name: ReactNode;
  count: number;
  /** 삭제 앞에 놓는 손잡이 */
  children?: ReactNode;
  /** 없으면 지울 수 없는 줄(기본 캘린더) */
  del?: { label: string; title: string; message: string; run: () => void };
}

/** 한 줄: (순서 손잡이), 색, 이름, 할 일 수, 손잡이, 삭제. 삭제를 누르면 그 줄에서 한 번 묻는다. */
function Line({ grip, color, name, count, children, del }: LineProps) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  const cancel = () => {
    setAsking(false);
    requestAnimationFrame(() => row.current?.querySelector<HTMLElement>(".sxc-del")?.focus());
  };
  if (asking && del)
    return (
      <li
        ref={row}
        className="ask"
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          e.stopPropagation();
          cancel();
        }}
      >
        <p>
          <b>{del.title}</b>
          {del.message}
        </p>
        <span>
          <Btn autoFocus onClick={cancel}>
            {t("common.cancel")}
          </Btn>
          <Btn
            kind="danger"
            onClick={() => {
              setAsking(false);
              del.run();
            }}
          >
            {t("common.delete")}
          </Btn>
        </span>
      </li>
    );
  return (
    <li ref={row}>
      {grip}
      {color}
      <span className="sxc-name">{name}</span>
      <span className="sxc-n">{t("settingsSheet.work.count", { n: count })}</span>
      {children}
      {del ? (
        <IconBtn label={del.label} className="sxc-del" onClick={() => setAsking(true)}>
          <Trash2 {...ico} />
        </IconBtn>
      ) : (
        <span />
      )}
    </li>
  );
}

/** 사용자 캘린더(실제 모드: /calendars, 데모: 화면 안 상태). 기본 캘린더는 이름을 바꾸거나 지울 수 없다. */
export function CalendarsBlock() {
  const { t } = useTranslation();
  const { calendars, calendarOf } = useUserCalendars();
  const actions = useUserCalendarActions();
  const { state } = useArchiveApp();
  const [name, setName] = useState("");
  return (
    <section className="sx-blk sxc cal" id="sx-r-calendars" aria-labelledby="sx-h-calendars">
      <div className="sxc-h">
        <h3 id="sx-h-calendars">{t("settingsSheet.row.calendars.t")}</h3>
        <span aria-hidden="true">{t("calendars.pushToGoogle")}</span>
      </div>
      <ul>
        {calendars.map((c) => (
          <Line
            key={c.id}
            color={
              <ColorPick
                value={c.color}
                shown={calendarColorVar(c.color)}
                swatch={calendarColorVar}
                label={`${c.name} ${t("calendars.color")}`}
                onPick={(color) => void actions.update(c.id, { color })}
              />
            }
            name={
              c.isDefault ? (
                <span className="sxc-fix">{c.name}</span>
              ) : (
                <NameInput name={c.name} label={t("calendars.name")} maxLength={50} onRename={(v) => void actions.update(c.id, { name: v })} />
              )
            }
            count={state.todos.filter((x) => calendarOf(x)?.id === c.id).length}
            del={
              c.isDefault
                ? undefined
                : {
                    label: `${c.name} ${t("common.delete")}`,
                    title: t("calendars.deleteTitle", { name: c.name }),
                    message: t("calendars.deleteMessage"),
                    run: () => void actions.remove(c.id),
                  }
            }
          >
            <span className="sxc-tg">
              <Toggle
                on={c.pushToGoogle}
                label={`${c.name} ${t("calendars.pushToGoogle")}`}
                onChange={(v) => void actions.update(c.id, { pushToGoogle: v })}
              />
            </span>
          </Line>
        ))}
      </ul>
      <form
        className="sxc-add"
        onSubmit={(e) => {
          e.preventDefault();
          const v = name.trim();
          // 실패하면(같은 이름 등) 적은 이름을 남겨 둔다
          if (v) void actions.add(v).then((id) => id && setName(""));
        }}
      >
        <input
          className="sx-in"
          value={name}
          maxLength={50}
          placeholder={t("calendars.addPlaceholder")}
          aria-label={t("calendars.addPlaceholder")}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
        />
        <Btn disabled={!name.trim()} type="submit">
          {t("calendars.add")}
        </Btn>
      </form>
    </section>
  );
}

export interface TagLinesProps {
  /** null 이면 불러오는 중 */
  items: TagInfo[] | null;
  onRename: (name: string, to: string) => void;
  onColor: (name: string, color: CalendarColor) => void;
  onReorder: (next: TagInfo[]) => void;
  onDelete: (name: string) => void;
}

export function TagLines({ items, onRename, onColor, onReorder, onDelete }: TagLinesProps) {
  const { t } = useTranslation();
  const list = useRef<HTMLUListElement>(null);
  const [said, setSaid] = useState("");
  const move = (from: number, to: number) => {
    if (!items || to < 0 || to >= items.length) return;
    onReorder(moveItem(items, from, to));
    setSaid(t("tags.moved", { name: items[from].name, i: to + 1, n: items.length }));
    // 줄이 옮겨지면 초점이 풀릴 수 있어 손잡이로 돌려준다
    requestAnimationFrame(() => list.current?.children[to]?.querySelector<HTMLElement>(".sxc-grip")?.focus());
  };
  const startDrag = useRowDrag(move);
  return (
    <section className="sx-blk sxc tag" id="sx-r-tags" aria-labelledby="sx-h-tags">
      <div className="sxc-h">
        <h3 id="sx-h-tags">{t("settingsSheet.row.tags.t")}</h3>
      </div>
      {items === null ? <p className="sxc-empty">{t("settingsSheet.loading")}</p> : null}
      {items?.length === 0 ? <p className="sxc-empty">{t("tags.empty")}</p> : null}
      <p className="sxc-say" role="status">
        {said}
      </p>
      <ul ref={list}>
        {items?.map((g, i) => (
          <Line
            key={g.name}
            grip={
              items.length > 1 ? (
                <button
                  type="button"
                  className="sxc-grip"
                  title={t("tags.move")}
                  aria-label={t("tags.moveLabel", { name: g.name })}
                  onPointerDown={startDrag}
                  onKeyDown={(e) => {
                    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                    e.preventDefault();
                    move(i, i + (e.key === "ArrowUp" ? -1 : 1));
                  }}
                >
                  <GripVertical {...ico} />
                </button>
              ) : (
                <span />
              )
            }
            color={
              <ColorPick
                value={g.color}
                shown={tagColor(g.name, g.color)}
                swatch={(c) => tagColor(g.name, c)}
                label={`${g.name} ${t("tags.color")}`}
                onPick={(c) => onColor(g.name, c)}
              />
            }
            name={<NameInput name={g.name} label={t("tags.name")} maxLength={20} onRename={(v) => onRename(g.name, v)} />}
            count={g.count}
            del={{
              label: `${g.name} ${t("common.delete")}`,
              title: t("tags.deleteTitle", { name: g.name }),
              message: t("tags.deleteMessage", { n: g.count }),
              run: () => onDelete(g.name),
            }}
          />
        ))}
      </ul>
    </section>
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
  /** 아직 보내지 않은 새 순서. 키보드로 여러 칸 옮길 때 한 번만 보낸다. */
  const order = useRef<{ names: string[]; timer: number } | null>(null);
  const dropOrder = () => {
    if (order.current) window.clearTimeout(order.current.timer);
    order.current = null;
  };
  const [queue] = useState(() => createWriteQueue(getSessionEpoch));
  const readSeq = useRef(0);
  const load = useCallback(() => {
    const seq = ++readSeq.current;
    apiListTags()
      .then((l) => {
        // 읽는 사이 새로 바꾼 것이 있으면 버린다(그 요청이 끝나면 다시 읽는다)
        if (seq === readSeq.current && !queue.busy() && !order.current) setItems(l);
      })
      .catch(fail);
  }, [fail, queue]);
  useEffect(() => {
    queue.listen({
      onError: (e) => {
        dropOrder();
        fail(e);
      },
      onIdle: () => {
        load();
        colors.refresh();
      },
    });
  });
  useEffect(load, [load]);
  const flushOrder = useCallback(() => {
    const names = order.current?.names;
    dropOrder();
    if (names) queue.push(() => apiReorderTags(names));
  }, [queue]);
  // 기다리는 사이 시트를 닫아도 순서는 저장한다
  useEffect(() => flushOrder, [flushOrder]);
  const run = (fn: () => Promise<unknown>, done?: () => void) => {
    flushOrder();
    queue.push(fn, done);
  };
  return (
    <TagLines
      items={items}
      onRename={(name, to) => {
        // 화면부터 바꿔 이어지는 순서·색 변경이 새 이름으로 나가게 한다. 실패하면 다시 읽어 되돌린다.
        // 이미 있는 태그와 합치는 것은 서버가 마친 뒤에 보인다.
        if (!items?.some((x) => x.name === to)) setItems((l) => l && l.map((x) => (x.name === name ? { ...x, name: to } : x)));
        run(() => apiUpdateTag(name, { name: to }), () => applyTagChange(name, to));
      }}
      onColor={(name, color) => run(() => apiUpdateTag(name, { color }))}
      onReorder={(next) => {
        setItems(next);
        dropOrder();
        order.current = { names: next.map((x) => x.name), timer: window.setTimeout(flushOrder, 400) };
      }}
      onDelete={(name) => run(() => apiDeleteTag(name), () => applyTagChange(name, null))}
    />
  );
}

/** 태그(데모: 서버 없이 화면 안 상태로만 바꾼다). */
export function TagsDemo({ initial }: { initial: TagInfo[] }) {
  const { state, applyTagChange } = useArchiveApp();
  const [items, setItems] = useState(initial);
  return (
    <TagLines
      items={items}
      onRename={(name, to) => {
        // 이미 있는 태그로 바꾸면 합친다: 색과 자리는 있던 태그의 것, 둘 다 붙은 할 일은 한 번만 센다(api.yaml 과 같게)
        const merged = state.todos.filter((x) => x.tags.includes(name) || x.tags.includes(to)).length;
        setItems((l) =>
          l.some((x) => x.name === to)
            ? l.filter((x) => x.name !== name).map((x) => (x.name === to ? { ...x, count: merged || x.count } : x))
            : l.map((x) => (x.name === name ? { ...x, name: to } : x)),
        );
        applyTagChange(name, to);
      }}
      onColor={(name, color) => setItems((l) => l.map((x) => (x.name === name ? { ...x, color } : x)))}
      onReorder={setItems}
      onDelete={(name) => {
        setItems((l) => l.filter((x) => x.name !== name));
        applyTagChange(name, null);
      }}
    />
  );
}
