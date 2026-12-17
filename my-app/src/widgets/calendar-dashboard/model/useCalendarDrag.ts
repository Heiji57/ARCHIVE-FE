import { useCallback, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { Todo } from "@/entities/todo/model/types";
import { useLatestRef } from "@/shared/lib/useLatestRef";
import { edgeDelta, scrollerAt, scrollerOf, viewRect } from "./autoScroll";
import { addDaysKey, daysBetween, isMultiDay } from "./eventInfo";
import { PX_PER_MIN, SNAP, clampMin, snapMin, timesOf } from "./grid";
import { MINUTES_IN_DAY, formatTime } from "./timeline";

/**
 * 캘린더 끌어 놓기(포인터). 놓을 곳은 DOM 속성으로 찾는다.
 * - [data-lane="YYYY-MM-DD"]: 하루 시간 칸. 날짜와 시각이 바뀐다(길이 유지).
 * - [data-adg][data-adg-start][data-adg-n]: 주간 종일 줄. 그 열의 날짜로, 시간은 빠진다.
 * - [data-drop="YYYY-MM-DD"]: 날짜 머리, 월간 칸. 날짜만 바뀐다.
 * 기간 할 일은 시작과 마감을 같은 날 수만큼 함께 옮긴다. 움직이지 않고 떼면 연다.
 * 빈 시간 칸을 누르거나 끌면 그 시간으로 새 할 일.
 * 시간 칸 블록은 위·아래 가장자리를 끌어 시작·끝 시각을 바꾼다.
 * 끄는 중 포인터가 스크롤 영역 위·아래 가장자리에 닿거나 밖으로 나가면 그쪽으로 자동 스크롤한다(autoScroll.ts).
 */

const THRESHOLD = 4;

export interface TodoChange {
  id: string;
  dateKey: string;
  dueDate: string | null;
  startTime: string | null;
  endTime: string | null;
}

/** 크기 바꾸기에서 끄는 쪽: 위(시작 시각) / 아래(끝 시각). */
export type ResizeEdge = "start" | "end";

export interface CreateRange {
  dateKey: string;
  startTime: string;
  endTime: string;
}

export interface DragPreview {
  /** 끄는 중인 할 일을 바꾼 모양(같은 id). */
  todo: Todo | null;
  /** 빈 칸을 끄는 중이면 만들 범위. */
  create: { dateKey: string; start: number; end: number } | null;
  /** 놓일 곳 강조(data-lane / data-drop 날짜). */
  over: string | null;
}

interface Session {
  mode: "move" | "resize" | "create";
  todo: Todo | null;
  /** resize: 끄는 쪽. */
  edge?: ResizeEdge;
  x0: number;
  y0: number;
  moved: boolean;
  /** move: 블록 안에서 잡은 곳(분). */
  grab: number;
  /** create: 시작 칸과 시작 분. resize: 끌기를 시작한 칸. */
  lane?: HTMLElement;
  startMin?: number;
  last: DragPreview | null;
  /** 옮기기: 머리 위에서 위로 자동 스크롤한 뒤 아직 머리 위에 머무는 중(맨 위에 닿아도 종일 줄로 바뀌지 않게). */
  autoUp?: boolean;
  /** 자동 스크롤할 영역(끄는 동안 포인터 아래 영역으로 바뀐다). */
  scroller: HTMLElement | null;
  /** 마지막 포인터 위치(자동 스크롤 중 포인터가 멈춰 있어도 미리보기를 다시 계산). */
  px: number;
  py: number;
}

const minuteIn = (el: HTMLElement, y: number) => (y - el.getBoundingClientRect().top) / PX_PER_MIN;

function targetAt(x: number, y: number) {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  if (!el) return null;
  const lane = el.closest<HTMLElement>("[data-lane]");
  if (lane) return { kind: "lane" as const, el: lane, date: lane.dataset.lane! };
  const adg = el.closest<HTMLElement>("[data-adg]");
  if (adg) {
    const r = adg.getBoundingClientRect();
    const n = Number(adg.dataset.adgN);
    const col = Math.max(0, Math.min(n - 1, Math.floor(((x - r.left) / r.width) * n)));
    return { kind: "allday" as const, el: adg, date: addDaysKey(adg.dataset.adgStart!, col) };
  }
  const drop = el.closest<HTMLElement>("[data-drop]");
  if (drop) return { kind: "drop" as const, el: drop, date: drop.dataset.drop! };
  return null;
}

function shift(todo: Todo, date: string): Pick<Todo, "dateKey" | "dueDate"> {
  if (isMultiDay(todo)) {
    const d = daysBetween(todo.dateKey, date);
    return { dateKey: date, dueDate: addDaysKey(todo.dueDate!, d) };
  }
  return { dateKey: date, dueDate: todo.dueDate ?? null };
}

export function useCalendarDrag(opts: {
  onCommit(change: TodoChange, original: Todo): void;
  onOpen(id: string): void;
  onCreate(range: CreateRange): void;
}) {
  const [preview, setPreview] = useState<DragPreview | null>(null);
  const ses = useRef<Session | null>(null);
  const optsRef = useLatestRef(opts);

  const compute = useCallback((s: Session, x: number, y0: number): DragPreview | null => {
    // 크기 바꾸기·새로 만들기는 포인터가 영역 밖으로 나가도 보이는 끝까지만 따라간다(자동 스크롤이 나머지를 맡음).
    const v = s.scroller ? viewRect(s.scroller) : null;
    const y = v && s.mode !== "move" ? Math.max(v.top, Math.min(v.bottom, y0)) : y0;
    if (s.mode === "create") {
      const lane = s.lane!;
      const m = clampMin(snapMin(minuteIn(lane, y)));
      const a = Math.min(s.startMin!, m);
      const b = Math.max(s.startMin! + SNAP * 2, m);
      return { todo: null, create: { dateKey: lane.dataset.lane!, start: a, end: Math.min(MINUTES_IN_DAY, b) }, over: null };
    }
    const todo = s.todo!;
    const tm = timesOf(todo);
    if (s.mode === "resize") {
      // 끌기를 시작한 칸(캘린더와 패널 시간표에 같은 날이 있어도 그 칸 기준).
      const lane =
        s.lane ??
        s.scroller?.querySelector<HTMLElement>(`[data-lane="${todo.dateKey}"]`) ??
        document.querySelector<HTMLElement>(`[data-lane="${todo.dateKey}"]`);
      if (!lane || !tm) return null;
      const m = clampMin(snapMin(minuteIn(lane, y)));
      if (s.edge === "start") {
        const start = Math.min(tm.end - SNAP, m);
        return { todo: { ...todo, startTime: formatTime(start), endTime: formatTime(tm.end) }, create: null, over: null };
      }
      const end = Math.max(tm.start + SNAP, m);
      return { todo: { ...todo, endTime: formatTime(end) }, create: null, over: null };
    }
    // 옮기기: 포인터가 영역 밖(아래 가장자리 너머 등)이면 보이는 끝의 칸을 놓을 곳으로 본다.
    const inX = !!v && x >= v.left && x <= v.right;
    const clamped = () => targetAt(x, Math.max(v!.top + 1, Math.min(v!.bottom - 1, y)));
    // 시간 칸 할 일을 위로 끌어 자동 스크롤하는 중(머리 위, 아직 더 올라갈 수 있음)이면
    // 머리의 종일 줄·날짜 머리에 놓이지 않고 보이는 맨 위 시간 칸을 놓을 곳으로 본다.
    // 맨 위에 닿은 뒤에도 머리 위에 머무는 동안은 그대로 시간 칸(종일로 놓으려면 시간 칸으로 내려왔다 다시 올라간다).
    const timed = !!tm && !isMultiDay(todo);
    const aboveGrid = inX && y < v!.top;
    if (!aboveGrid) s.autoUp = false;
    else if (timed && s.scroller!.scrollTop > 0) s.autoUp = true;
    let tg = aboveGrid && s.autoUp ? clamped() : targetAt(x, y);
    if (!tg && inX) tg = clamped();
    if (!tg) return s.last;
    if (tg.kind === "lane" && !isMultiDay(todo)) {
      const dur = tm ? tm.end - tm.start : 60;
      const start = Math.max(0, Math.min(MINUTES_IN_DAY - dur, snapMin(minuteIn(tg.el, y) - s.grab)));
      return {
        todo: { ...todo, dateKey: tg.date, startTime: formatTime(start), endTime: formatTime(start + dur) },
        create: null,
        over: tg.date,
      };
    }
    if (tg.kind === "allday") {
      return {
        todo: { ...todo, ...shift(todo, tg.date), startTime: null, endTime: null },
        create: null,
        over: tg.date,
      };
    }
    return { todo: { ...todo, ...shift(todo, tg.date) }, create: null, over: tg.date };
  }, []);

  const begin = useCallback(
    (s: Session, e: RPointerEvent<HTMLElement>) => {
      ses.current = s;
      const move = (ev: PointerEvent) => {
        const cur = ses.current;
        if (!cur) return;
        cur.px = ev.clientX;
        cur.py = ev.clientY;
        if (!cur.moved && Math.max(Math.abs(ev.clientX - cur.x0), Math.abs(ev.clientY - cur.y0)) < THRESHOLD) return;
        cur.moved = true;
        // 옮기기는 화면 사이로도 놓이므로(보드 → 패널 시간표) 포인터 아래 영역을 따라간다.
        if (cur.mode === "move") cur.scroller = scrollerAt(ev.clientX, ev.clientY) ?? cur.scroller;
        const p = compute(cur, ev.clientX, ev.clientY);
        cur.last = p;
        setPreview(p);
      };
      // 가장자리 자동 스크롤: 포인터가 멈춰 있어도 매 프레임 확인하고, 스크롤했으면 미리보기를 다시 계산.
      let raf = 0;
      const tick = () => {
        raf = requestAnimationFrame(tick);
        const cur = ses.current;
        if (!cur || !cur.moved || !cur.scroller) return;
        const el = cur.scroller;
        const d = edgeDelta(el, cur.px, cur.py);
        if (!d) return;
        const before = el.scrollTop;
        el.scrollTop = before + d;
        if (el.scrollTop === before) return;
        const p = compute(cur, cur.px, cur.py);
        cur.last = p;
        setPreview(p);
      };
      raf = requestAnimationFrame(tick);
      const stop = () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", cancel);
      };
      const up = () => {
        stop();
        const cur = ses.current;
        ses.current = null;
        setPreview(null);
        if (!cur) return;
        const o = optsRef.current;
        if (cur.mode === "create") {
          const c = cur.last?.create;
          if (cur.moved && c) o.onCreate({ dateKey: c.dateKey, startTime: formatTime(c.start), endTime: formatTime(c.end) });
          else {
            const start = Math.min(MINUTES_IN_DAY - 60, Math.floor(cur.startMin! / 30) * 30);
            o.onCreate({ dateKey: cur.lane!.dataset.lane!, startTime: formatTime(start), endTime: formatTime(start + 60) });
          }
          return;
        }
        if (!cur.moved) {
          if (cur.mode === "move") o.onOpen(cur.todo!.id);
          return;
        }
        const t = cur.last?.todo;
        const a = cur.todo!;
        if (!t) return;
        if (
          t.dateKey === a.dateKey &&
          (t.dueDate ?? null) === (a.dueDate ?? null) &&
          (t.startTime ?? null) === (a.startTime ?? null) &&
          (t.endTime ?? null) === (a.endTime ?? null)
        )
          return;
        o.onCommit(
          { id: a.id, dateKey: t.dateKey, dueDate: t.dueDate ?? null, startTime: t.startTime ?? null, endTime: t.endTime ?? null },
          a,
        );
      };
      const cancel = () => {
        stop();
        ses.current = null;
        setPreview(null);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", cancel);
      e.preventDefault();
    },
    [compute, optsRef],
  );

  const startMove = useCallback(
    (e: RPointerEvent<HTMLElement>, todo: Todo) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const lane = (e.currentTarget.closest("[data-lane]") as HTMLElement | null) ?? null;
      const tm = timesOf(todo);
      const grab = lane && tm ? minuteIn(lane, e.clientY) - tm.start : 0;
      const scroller = scrollerOf(e.currentTarget);
      begin({ mode: "move", todo, x0: e.clientX, y0: e.clientY, moved: false, grab, last: null, scroller, px: e.clientX, py: e.clientY }, e);
    },
    [begin],
  );

  const startResize = useCallback(
    (e: RPointerEvent<HTMLElement>, todo: Todo, edge: ResizeEdge = "end") => {
      if (e.button !== 0) return;
      const scroller = scrollerOf(e.currentTarget);
      const lane = e.currentTarget.closest<HTMLElement>("[data-lane]") ?? undefined;
      begin(
        { mode: "resize", todo, edge, x0: e.clientX, y0: e.clientY, moved: false, grab: 0, lane, last: null, scroller, px: e.clientX, py: e.clientY },
        e,
      );
    },
    [begin],
  );

  /** 빈 시간 칸에서 누르기 시작. */
  const startCreate = useCallback(
    (e: RPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      const lane = e.currentTarget;
      const startMin = clampMin(Math.floor(minuteIn(lane, e.clientY) / SNAP) * SNAP);
      const scroller = scrollerOf(lane);
      begin(
        { mode: "create", todo: null, x0: e.clientX, y0: e.clientY, moved: false, grab: 0, lane, startMin, last: null, scroller, px: e.clientX, py: e.clientY },
        e,
      );
    },
    [begin],
  );

  return { preview, startMove, startResize, startCreate };
}

/** 끄는 중이면 그 할 일을 미리보기 모양으로 바꾼 목록. */
export function applyPreview(todos: Todo[], preview: DragPreview | null): Todo[] {
  const t = preview?.todo;
  if (!t) return todos;
  return todos.map((x) => (x.id === t.id ? t : x));
}
