import { describe, expect, it } from "vitest";
import { dayPartOf, minutesInTz, sceneSvg } from "./dayPart";

describe("dayPart", () => {
  it("경계 시각", () => {
    const at = (h: number, m = 0) => dayPartOf(h * 60 + m);
    expect([at(4, 59), at(5), at(9, 59), at(10), at(16, 59), at(17), at(19, 59), at(20), at(0)]).toEqual([
      "night", "dawn", "dawn", "day", "day", "dusk", "dusk", "night", "night",
    ]);
  });
  it("같은 순간도 사용자 시간대마다 때가 다르다", () => {
    const now = new Date("2026-12-22T23:30:00Z");
    expect(minutesInTz(now, "Asia/Seoul")).toBe(8 * 60 + 30);
    expect(minutesInTz(now, "America/New_York")).toBe(18 * 60 + 30);
    expect(minutesInTz(now, "UTC")).toBe(23 * 60 + 30);
    expect(minutesInTz(new Date("2026-12-22T00:05:00Z"), "UTC")).toBe(5);
  });
  it("모르는 시간대는 기기 시각", () => {
    const now = new Date();
    expect(minutesInTz(now, "Mars/Base")).toBe(now.getHours() * 60 + now.getMinutes());
  });
  it("그림은 폭에 맞고 빈 값이 없다", () => {
    const s = sceneSvg(1180, "dusk");
    expect(s).toContain('width="1180"');
    expect(s).not.toContain("NaN");
  });
});
