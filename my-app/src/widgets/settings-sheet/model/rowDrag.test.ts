import { describe, expect, it } from "vitest";
import { dropIndex, moveItem } from "./rowDrag";

describe("moveItem", () => {
  it("아래로, 위로 옮기고 원래 배열은 그대로 둔다", () => {
    const a = ["a", "b", "c", "d"];
    expect(moveItem(a, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(a, 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(a).toEqual(["a", "b", "c", "d"]);
  });
});

describe("dropIndex", () => {
  const mids = [24, 72, 120, 168];
  it("반 칸을 넘으면 자리가 바뀐다", () => {
    expect(dropIndex(mids, 72 + 23)).toBe(1);
    expect(dropIndex(mids, 72 + 25)).toBe(2);
    expect(dropIndex(mids, 72 - 25)).toBe(0);
  });
  it("양 끝을 벗어나지 않는다", () => {
    expect(dropIndex(mids, 9999)).toBe(3);
    expect(dropIndex(mids, -9999)).toBe(0);
  });
});
