import { describe, expect, it } from "vitest";
import type { Todo } from "@/entities/todo/model/types";
import { isSeriesException } from "./selectors";

const todo = (over: Partial<Todo>) => ({ isVirtual: false, seriesId: null, recurrenceRule: null, ...over }) as Todo;

describe("isSeriesException", () => {
  it("따로 고친 회차만 참이다", () => {
    expect(isSeriesException(todo({ seriesId: "a" }))).toBe(true);
    expect(isSeriesException(todo({ seriesId: "a", isVirtual: true }))).toBe(false);
    expect(isSeriesException(todo({ recurrenceRule: { unit: "day", interval: 1, until: null } }))).toBe(false);
    expect(isSeriesException(todo({}))).toBe(false);
  });
});
