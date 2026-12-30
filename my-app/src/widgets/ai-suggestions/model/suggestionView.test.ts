import { describe, expect, it } from "vitest";
import type { AiSuggestion as ServerSuggestion } from "@/entities/ai/model/types";
import { todo } from "@/widgets/right-panel-tabs/model/testTodo";
import { dropUndone, fromServer, isStillOpen, missedToMove, slotPassed } from "./suggestionView";

const TODAY = "2026-12-29";
const server = (p: Partial<ServerSuggestion> = {}): ServerSuggestion => ({
  id: "s1",
  kind: "overdue",
  todoId: "t1",
  title: "문서 정리",
  reason: "",
  reasonCode: "overdue",
  learned: false,
  slot: null,
  actions: [
    { code: "to_today", label: "오늘로", patch: { date_key: TODAY } },
    { code: "to_tomorrow", label: "내일로", patch: { date_key: "2026-12-30" } },
  ],
  status: "shown",
  ...p,
});
const view = (p: Partial<ServerSuggestion> = {}) => fromServer(server(p), TODAY, "Asia/Seoul");

describe("fromServer", () => {
  it("UTC 칸을 사용자 시간대의 시각과 오늘 날짜로 바꾼다", () => {
    // 서울 12/29 08:00 은 UTC 로 전날 23:00 이다.
    const s = view({ kind: "habit", todoId: null, slot: { start: "2026-12-28T23:00:00Z", end: "2026-12-29T00:30:00Z" } });
    expect(s).toMatchObject({ todoId: null, dateKey: TODAY, startTime: "08:00", endTime: "09:30" });
  });
  it("칸이 없으면 시간도 없다", () => {
    expect(view()).toMatchObject({ dateKey: TODAY, startTime: null, endTime: null });
  });
});

describe("isStillOpen", () => {
  const open = (p: Parameters<typeof todo>[0], s = view()) => isStillOpen(s, [todo(p)], TODAY);
  it("놓친 할 일: 끝냈거나 오늘 이후로 옮겼으면 빠진다", () => {
    expect(open({ id: "t1", dateKey: "2026-12-27" })).toBe(true);
    expect(open({ id: "t1", dateKey: "2026-12-27", status: "done" })).toBe(false);
    expect(open({ id: "t1", dateKey: TODAY })).toBe(false);
    expect(open({ id: "t1", dateKey: "2026-12-20", dueDate: "2026-12-31" })).toBe(false);
  });
  it("빈 칸: 이미 시간을 정했으면 빠진다", () => {
    expect(open({ id: "t1", dateKey: TODAY, startTime: "10:00" }, view({ kind: "free_slot" }))).toBe(false);
  });
  it("불러오지 않은 할 일과 습관은 그대로 보인다", () => {
    expect(open({ id: "other" })).toBe(true);
    expect(open({ id: "t1" }, view({ kind: "habit", todoId: null }))).toBe(true);
  });
});

describe("slotPassed", () => {
  const s = view({ kind: "habit", todoId: null, slot: { start: "2026-12-29T06:00:00Z", end: "2026-12-29T07:00:00Z" } }); // 서울 15:00
  it("시작 시각이 지나면 지난 칸이다", () => {
    expect(slotPassed(s, 15 * 60)).toBe(false);
    expect(slotPassed(s, 15 * 60 + 1)).toBe(true);
  });
  it("칸이 없으면 지나지 않는다", () => {
    expect(slotPassed(view(), 23 * 60)).toBe(false);
  });
});

describe("missedToMove", () => {
  it("적용하지 않은 놓친 할 일만", () => {
    const items = [view(), view({ id: "s2" }), view({ id: "s3", kind: "free_slot" })];
    expect(missedToMove(items, new Set(["s2"])).map((s) => s.id)).toEqual(["s1"]);
  });
});

describe("dropUndone", () => {
  it("따로 되돌린 추천은 묶음에서 빠져, 다시 적용해도 세지 않는다", () => {
    const moved = dropUndone(["s1", "s2"], new Set(["s1"]));
    expect(moved).toEqual(["s2"]);
    expect(dropUndone(moved, new Set(moved))).toEqual([]);
  });
});
