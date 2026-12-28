import { afterEach, describe, expect, it, vi } from "vitest";
import { dtf } from "./dtf";

afterEach(() => vi.restoreAllMocks());

describe("dtf", () => {
  it("언어와 옵션이 같으면 만들어 둔 것을 다시 쓴다", () => {
    expect(dtf("ko-KR", { month: "long", day: "numeric" })).toBe(dtf("ko-KR", { month: "long", day: "numeric" }));
  });

  it("언어, 옵션, 시간대가 다르면 섞이지 않는다", () => {
    const at = new Date("2026-12-28T00:00:00Z");
    const hour = (timeZone: string) => dtf("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(at);
    expect([hour("Asia/Seoul"), hour("UTC")]).toEqual(["09", "00"]);
    expect(dtf("ko-KR", { month: "long" })).not.toBe(dtf("en-US", { month: "long" }));
  });

  it("시간대를 안 줬으면 기기 시간대가 바뀐 뒤 새로 만든다", () => {
    const offset = vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(-540);
    const before = dtf("ko-KR", { hour: "numeric" });
    offset.mockReturnValue(0);
    expect(dtf("ko-KR", { hour: "numeric" })).not.toBe(before);
  });

  it("잘못된 시간대는 매번 예외를 던진다", () => {
    const bad = () => dtf("en-CA", { timeZone: "No/Where" });
    expect(bad).toThrow(RangeError);
    expect(bad).toThrow(RangeError);
  });
});
