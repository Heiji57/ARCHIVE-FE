import { expect, it } from "vitest";
import { dateChunks } from "./dateChunks";

it("62일 이하 구간으로 묶고 빈 틈은 건너뛴다", () => {
  expect(dateChunks([])).toEqual([]);
  expect(dateChunks(["2026-03-01", "2026-01-01", "2026-03-03", "2026-03-04", "2026-01-01"])).toEqual([
    { from: "2026-01-01", to: "2026-03-03" },
    { from: "2026-03-04", to: "2026-03-04" },
  ]);
});
