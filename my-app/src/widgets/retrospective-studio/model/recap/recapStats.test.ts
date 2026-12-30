import { describe, expect, it } from "vitest";
import type { JournalEntry } from "@/entities/entry/model/types";
import { parseRecap } from "@/entities/entry/lib/recapMarkdown";
import type { Todo } from "@/entities/todo/model/types";
import { buildRecapStats, findRef, recapUnits, sceneIds } from "./recapStats";

let n = 0;
const todo = (dateKey: string, title = "할 일", x: Partial<Todo> = {}): Todo =>
  ({ id: `t${n++}`, title, dateKey, status: "done", isVirtual: false, dueDate: null, completedAt: null, createdAt: "", tags: [], ...x }) as Todo;
const entry = (retroType: JournalEntry["retroType"], dateKey: string, title: string, content = "글", x: Partial<JournalEntry> = {}): JournalEntry =>
  ({ id: `e${n++}`, retroType, dateKey, title, content, isSummary: retroType !== "daily", status: retroType === "daily" ? null : "completed", folderId: null, ...x }) as JournalEntry;
const week = { kind: "weekly", start: "2026-10-26", end: "2026-11-01", today: "2026-12-01", weekStart: "mon" } as const;

describe("recapUnits", () => {
  it("월간은 날이 더 많이 든 달의 주로 묶는다", () => {
    const oct = recapUnits("monthly", "2026-10-01", "2026-10-31", "mon");
    expect(oct.map((u) => u.rangeStart)).toEqual(["2026-09-28", "2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"]);
    expect(oct[0]).toMatchObject({ from: "2026-10-01", to: "2026-10-04", rangeEnd: "2026-10-04" });
    expect(oct[4]).toMatchObject({ from: "2026-10-26", to: "2026-10-31", rangeEnd: "2026-11-01" });
    const feb = recapUnits("monthly", "2026-02-01", "2026-02-28", "mon");
    expect(feb.map((u) => u.rangeStart)).toEqual(["2026-02-02", "2026-02-09", "2026-02-16", "2026-02-23"]);
    expect(feb[0].from).toBe("2026-02-01"); // 1월 주에 든 2/1 은 가까운 주에 더한다
  });

  it("어느 달이든 모든 날이 한 번씩, 4~5주에 든다", () => {
    for (const ws of ["mon", "sun"] as const)
      for (let y = 2025; y <= 2028; y += 1)
        for (let m = 1; m <= 12; m += 1) {
          const ym = `${y}-${String(m).padStart(2, "0")}`;
          const last = new Date(y, m, 0, 12).getDate();
          const u = recapUnits("monthly", `${ym}-01`, `${ym}-${last}`, ws);
          expect(u.length === 4 || u.length === 5, `${ym} ${ws}`).toBe(true);
          expect(u[0].from).toBe(`${ym}-01`);
          expect(u[u.length - 1].to).toBe(`${ym}-${last}`);
          for (let i = 1; i < u.length; i += 1) expect(+u[i].from.slice(8)).toBe(+u[i - 1].to.slice(8) + 1);
        }
  });

  it("주간은 시작일부터 끝일까지 하루씩, 길이가 달라도 된다", () => {
    expect(recapUnits("weekly", "2026-10-26", "2026-11-01", "mon")).toHaveLength(7);
    expect(recapUnits("weekly", "2026-11-30", "2026-12-12", "sun")).toHaveLength(13);
  });

  it("연간은 열두 달", () => {
    const u = recapUnits("yearly", "2024-01-01", "2024-12-31", "mon");
    expect(u).toHaveLength(12);
    expect(u[1]).toMatchObject({ key: "2024-02", from: "2024-02-01", to: "2024-02-29" });
  });
});

describe("buildRecapStats", () => {
  it("끝낸 날에 세고 가상 회차, 안 끝난 일, 기간 밖은 뺀다", () => {
    const s = buildRecapStats({
      ...week,
      todos: [
        todo("2026-10-26", "가"),
        todo("2026-10-26", "가상", { isVirtual: true }),
        todo("2026-10-26", "하는 중", { status: "in-progress" }),
        todo("2026-10-25", "기간 밖"),
        todo("2026-10-20", "여러 날", { dueDate: "2026-11-05", completedAt: "2026-10-30T03:00:00Z" }),
      ],
      entries: [],
    });
    expect(s.units.map((u) => u.count)).toEqual([1, 0, 0, 0, 1, 0, 0]);
    expect(s.total).toBe(2);
    expect(s.units[4].tasks).toEqual(["여러 날"]);
  });

  it("개수가 같으면 더 늦은 날이 가장 바빴던 날이고, 없으면 -1", () => {
    expect(buildRecapStats({ ...week, todos: [todo("2026-10-26"), todo("2026-10-29")], entries: [] }).busiest).toBe(3);
    expect(buildRecapStats({ ...week, todos: [], entries: [] })).toMatchObject({ busiest: -1, max: 0, total: 0, written: 0 });
  });

  it("진행 중인 기간은 오늘까지만 센다", () => {
    const s = buildRecapStats({ ...week, today: "2026-10-28", todos: [todo("2026-10-28"), todo("2026-10-30")], entries: [entry("daily", "2026-10-27", "")] });
    expect(s.total).toBe(1);
    expect(s.days).toHaveLength(3);
    expect(s.units).toHaveLength(7);
    expect(s.written).toBe(1);
  });

  it("날 제목: 회고 제목, 첫 끝낸 일, 회고 첫 글 순서", () => {
    const s = buildRecapStats({
      ...week,
      todos: [todo("2026-10-26", "끝낸 일"), todo("2026-10-27", "끝낸 일 2")],
      entries: [
        entry("daily", "2026-10-26", "내가 붙인 제목"),
        entry("daily", "2026-10-27", "2026-10-27 일일 회고"),
        entry("daily", "2026-10-28", "", "## 오늘\n- 본문 첫 글"),
        entry("daily", "2026-10-29", "", "   "),
      ],
    });
    expect(s.units.slice(0, 4).map((u) => u.title)).toEqual(["내가 붙인 제목", "끝낸 일 2", "본문 첫 글", ""]);
    expect(s.units[3].entry).toBeNull(); // 빈 회고는 쓴 것이 아니다
    expect(s.written).toBe(3);
  });

  it("주 제목: 주간 회고의 기간 제목, 없으면 가장 바빴던 날의 제목", () => {
    const s = buildRecapStats({
      kind: "monthly", start: "2026-10-01", end: "2026-10-31", today: "2026-12-01", weekStart: "mon",
      todos: [todo("2026-10-05", "하나"), todo("2026-10-06", "둘"), todo("2026-10-06", "셋")],
      entries: [
        entry("weekly", "2026-10-26", "Week 44", "# 월간 뷰를 끝낸 한 주\n**가** 했다."),
        entry("weekly", "2026-10-05", "Week 41", "## 예전 모양\n- x"),
      ],
    });
    expect(s.units[4].title).toBe("월간 뷰를 끝낸 한 주");
    expect(s.units[4].entry?.dateKey).toBe("2026-10-26");
    expect(s.units[1].title).toBe("둘");
    expect(s.units[1].entry?.dateKey).toBe("2026-10-05");
    expect(s.units[0].entry).toBeNull();
  });

  it("만드는 중이거나 실패한 하위 요약은 잇지 않는다", () => {
    const s = buildRecapStats({
      kind: "yearly", start: "2026-01-01", end: "2026-12-31", today: "2026-12-31", weekStart: "mon", todos: [],
      entries: [entry("monthly", "2026-10-01", "", "", { status: "pending" }), entry("monthly", "2026-09-01", "", "# 구월\n**x** 한 달")],
    });
    expect(s.units[9].entry).toBeNull();
    expect(s.units[8].title).toBe("구월");
  });
});

describe("sceneIds", () => {
  const doc = parseRecap("# 제목\n**x** 했다.\n\n## a\n- 1\n\n## b\n- 2");
  const stats = (todos: Todo[], entries: JournalEntry[] = []) => buildRecapStats({ ...week, todos, entries });
  it("전부 있을 때", () => {
    expect(sceneIds(doc, stats([todo("2026-10-26")], [entry("daily", "2026-10-26", "")]))).toEqual(["title", "done", "busy", "written", "sentence", "sec-0", "sec-1", "final"]);
  });
  it("숫자가 없는 장면은 뺀다", () => {
    expect(sceneIds(doc, stats([]))).toEqual(["title", "sentence", "sec-0", "sec-1", "final"]);
    expect(sceneIds(doc, stats([], [entry("daily", "2026-10-26", "")]))).toEqual(["title", "written", "sentence", "sec-0", "sec-1", "final"]);
    expect(sceneIds(doc, null)).toEqual(["title", "sentence", "sec-0", "sec-1", "final"]);
  });
  it("예전 요약도 한 일이 있으면 그 장면을 보인다", () => {
    const old = parseRecap("## a\n- 1");
    expect(sceneIds(old, stats([todo("2026-10-26")]))).toContain("sentence");
    expect(sceneIds(old, null)).toEqual(["title", "sec-0", "final"]);
  });
  it("섹션은 여섯 장면까지", () => {
    const many = parseRecap(Array.from({ length: 8 }, (_, i) => `## ${i}\n- x`).join("\n"));
    expect(sceneIds(many, null).filter((x) => x.startsWith("sec-"))).toHaveLength(6);
  });
});

describe("findRef", () => {
  it("그날 쓴 일일 회고만 찾고, 같은 날 시작한 요약이나 빈 회고는 고르지 않는다", () => {
    const day = entry("daily", "2026-10-27", "화");
    const list = [entry("weekly", "2026-10-26", "주간"), entry("daily", "2026-10-28", "빈 날", " "), day];
    expect(findRef(list, "2026-10-27")).toBe(day);
    expect(findRef(list, "2026-10-26")).toBeNull();
    expect(findRef(list, "2026-10-28")).toBeNull();
  });
});
