import { describe, expect, it } from "vitest";
import { applyUiPreferences, diffUiPreferences, mergeSettingsPatch } from "./uiPreferences";

describe("uiPreferences", () => {
  it("바뀐 키만 고르고 없어진 키는 null", () => {
    expect(diffUiPreferences({ a: 1, b: [1, 2], c: "x" }, { a: 1, b: [1, 2, 3] })).toEqual({ b: [1, 2, 3], c: null });
    expect(diffUiPreferences({ b: [1] }, { b: [1] })).toEqual({});
  });
  it("diff 를 얹으면 next 가 된다", () => {
    const cur = { a: 1, c: "x" };
    const next = { a: 2, d: { e: 1 } };
    expect(applyUiPreferences(cur, diffUiPreferences(cur, next))).toEqual(next);
  });
  it("잇달아 바꾼 두 키가 모두 남는다", () => {
    expect(mergeSettingsPatch({ uiPreferences: { seenRecaps: ["w"] } }, { uiPreferences: { startTab: "todos", x: null } })).toEqual({
      uiPreferences: { seenRecaps: ["w"], startTab: "todos", x: null },
    });
    expect(mergeSettingsPatch({ locale: "ko" } as object, { uiPreferences: { a: 1 }, locale: undefined })).toEqual({ locale: "ko", uiPreferences: { a: 1 } });
  });
});
