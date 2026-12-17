import { describe, expect, it } from "vitest";
import type { Todo } from "@/entities/todo/model/types";
import { buildSlotDays, pickExpanded, type SlotItem } from "./slots";

const todo = (id: string, dateKey: string, startTime: string, endTime: string): Todo =>
  ({ id, title: id, dateKey, startTime, endTime, status: "todo", tags: [] }) as unknown as Todo;

const item = (key: string, date: string, start: number | null, end: number | null, extra: Partial<SlotItem> = {}): SlotItem => ({
  key,
  title: key,
  date,
  start,
  end,
  clash: false,
  from: null,
  todoId: null,
  ...extra,
});

const kinds = (d: ReturnType<typeof buildSlotDays>[number]) =>
  d.lines.map((l) => (l.kind === "ctx" ? `ctx:${l.id}` : l.kind === "new" ? `new:${l.item.key}` : l.kind === "gap" ? `gap:${l.minutes}` : `none:${l.side}`));

describe("buildSlotDays", () => {
  const todos = [
    todo("standup", "2026-12-17", "09:00", "09:30"),
    todo("lunch", "2026-12-17", "12:00", "13:00"),
    todo("meet", "2026-12-17", "14:00", "15:30"),
  ];

  it("새 일마다 바로 앞·뒤만, 사이 기존 일정은 한 번만", () => {
    const [d] = buildSlotDays([item("a", "2026-12-17", 600, 660), item("b", "2026-12-17", 840, 900)], todos);
    expect(kinds(d)).toEqual(["ctx:standup", "new:a", "ctx:lunch", "ctx:meet", "new:b", "none:after"]);
    // b 는 meet 과 겹친다
    expect(d.clash).toBe(true);
    expect(d.count).toBe(2);
  });

  it("사이에 기존 일정이 없고 1시간 이상 비면 빔 한 줄", () => {
    const [d] = buildSlotDays([item("a", "2026-12-18", 600, 660), item("b", "2026-12-18", 840, 900)], todos);
    expect(kinds(d)).toEqual(["none:before", "new:a", "gap:180", "new:b", "none:after"]);
  });

  it("옮기는 할 일 자신은 앞뒤에 보이지 않고, 날짜별로 정렬", () => {
    const days = buildSlotDays(
      [item("m", "2026-12-17", 780, 840, { todoId: "lunch" }), item("z", "2026-12-16", null, null)],
      todos,
    );
    expect(days.map((d) => d.date)).toEqual(["2026-12-16", "2026-12-17"]);
    expect(kinds(days[1])).toEqual(["ctx:standup", "new:m", "ctx:meet", ]);
    expect(kinds(days[0])).toEqual(["new:z"]);
  });
});

describe("pickExpanded", () => {
  const d = (date: string, clash = false) => ({ date, lines: [], count: 1, clash });
  it("3일 이하는 모두, 4일 이상은 겹친 날 먼저 2개", () => {
    expect(pickExpanded([d("a"), d("b"), d("c")], 2).size).toBe(3);
    expect([...pickExpanded([d("a"), d("b"), d("c", true), d("e")], 2)]).toEqual(["c", "a"]);
  });
  it("좁은 곳(1개)은 겹친 날 또는 첫날만", () => {
    expect([...pickExpanded([d("a"), d("b")], 1)]).toEqual(["a"]);
  });
});
