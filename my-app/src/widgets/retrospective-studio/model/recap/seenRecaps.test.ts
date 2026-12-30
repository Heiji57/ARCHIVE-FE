import { describe, expect, it } from "vitest";
import type { JournalEntry } from "@/entities/entry/model/types";
import { addSeen, isSeen, pickAutoRecap, readSeen, recapKey } from "./seenRecaps";

const sum = (retroType: JournalEntry["retroType"], dateKey: string, x: Partial<JournalEntry> = {}): JournalEntry =>
  ({ id: `${retroType}${dateKey}`, retroType, dateKey, title: "", content: "## a\n- b", isSummary: true, status: "completed", ...x }) as JournalEntry;
const TODAY = "2027-01-04"; // 월요일
const W = sum("weekly", "2026-12-28");
const M = sum("monthly", "2026-12-01");
const Y = sum("yearly", "2026-01-01");

describe("recapKey", () => {
  it("종류와 시작일", () => {
    expect([W, M, Y].map(recapKey)).toEqual(["w:2026-12-28", "m:2026-12-01", "y:2026-01-01"]);
    expect(recapKey(sum("monthly", "2026-10-31"))).toBe("m:2026-10-01");
  });
});

describe("pickAutoRecap", () => {
  it("연간, 월간, 주간 순서로 하나씩", () => {
    const all = [W, M, Y];
    expect(pickAutoRecap(all, [], TODAY)).toBe(Y);
    expect(pickAutoRecap(all, [recapKey(Y)], TODAY)).toBe(M);
    expect(pickAutoRecap(all, [recapKey(Y), recapKey(M)], TODAY)).toBe(W);
    expect(pickAutoRecap(all, all.map(recapKey), TODAY)).toBeNull();
  });
  it("가장 최근 것을 봤으면 밀린 옛 회고를 띄우지 않는다", () => {
    expect(pickAutoRecap([W, sum("weekly", "2026-12-21")], [recapKey(W)], TODAY)).toBeNull();
  });
  it("끝난 지 31일까지", () => {
    expect(pickAutoRecap([sum("weekly", "2026-11-28", { periodEnd: "2026-12-04" })], [], TODAY)).not.toBeNull();
    expect(pickAutoRecap([sum("weekly", "2026-11-27", { periodEnd: "2026-12-03" })], [], TODAY)).toBeNull();
  });
  it("진행 중, 만드는 중, 실패, 빈 기간, 일간은 뜨지 않는다", () => {
    expect(pickAutoRecap([sum("weekly", "2027-01-04")], [], TODAY)).toBeNull();
    expect(pickAutoRecap([{ ...W, status: "pending" }], [], TODAY)).toBeNull();
    expect(pickAutoRecap([{ ...W, status: "failed" }], [], TODAY)).toBeNull();
    expect(pickAutoRecap([{ ...W, content: "이 기간에 기록된 회고가 없습니다." }], [], TODAY)).toBeNull();
    expect(pickAutoRecap([{ ...W, retroType: "daily", isSummary: false }], [], TODAY)).toBeNull();
  });
});

describe("확인 기록", () => {
  it("모양이 이상한 값은 버린다", () => {
    expect(readSeen({})).toEqual([]);
    expect(readSeen({ seenRecaps: "x" })).toEqual([]);
    expect(readSeen({ seenRecaps: ["w:2026-10-26", 3] })).toEqual(["w:2026-10-26"]);
  });
  it("120개까지만 남기고, 가득 차면 더 옛 기간은 본 것으로 친다", () => {
    let l: string[] = [];
    for (let i = 0; i < 125; i += 1) l = addSeen(l, `w:${2000 + i}-01-01`);
    expect(l).toHaveLength(120);
    expect(l[0]).toBe("w:2005-01-01");
    expect(isSeen(l, "w:2004-01-01")).toBe(true);
    expect(isSeen(l, "m:2050-06-01")).toBe(false);
    expect(isSeen(["w:2026-10-26"], "w:2020-01-06")).toBe(false);
    expect(JSON.stringify(l).length).toBeLessThan(2100);
  });
  it("같은 것을 두 번 넣지 않는다", () => {
    expect(addSeen(["w:2026-10-26"], "w:2026-10-26")).toHaveLength(1);
  });
});

describe("기록이 가득 찼을 때", () => {
  it("가장 오래된 것과 같은 날 시작한 기간은 본 것으로 쳐서 다시 적지 않는다", () => {
    const full = ["y:2026-01-01", ...Array.from({ length: 119 }, (_, i) => `w:2027-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + Math.floor(i / 12)).padStart(2, "0")}`)];
    expect(full).toHaveLength(120);
    expect(isSeen(full, "m:2026-01-01")).toBe(true);
    expect(isSeen(full, "m:2026-02-01")).toBe(false);
  });
});
