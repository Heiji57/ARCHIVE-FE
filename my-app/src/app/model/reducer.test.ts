import { describe, expect, it } from "vitest";
import type { JournalEntry } from "@/entities/entry/model/types";
import type { AppState } from "./types";
import { appReducer } from "./reducer";

const entry = (id: string, over: Partial<JournalEntry> = {}) =>
  ({ id, dateKey: "2026-12-20", retroType: "daily", title: id, content: `${id} 본문`, ...over }) as JournalEntry;
const state = (...entries: JournalEntry[]) => ({ entries }) as unknown as AppState;
const target = { dateKey: "2026-12-20", retroType: "daily" as const };

describe("entries/replaceDates", () => {
  it("그 날짜·종류에서 응답에 없는 회고만 뺀다", () => {
    const s = state(entry("a"), entry("other", { dateKey: "2026-12-19" }), entry("weekly", { retroType: "weekly" }), entry("sum", { isSummary: true }));
    const next = appReducer(s, { type: "entries/replaceDates", payload: { targets: [target], entries: [entry("b")] } });
    expect(next.entries.map((e) => e.id).sort()).toEqual(["b", "other", "sum", "weekly"]);
  });

  it("저장하지 않은 글이 있는 회고는 남기고 덮지 않는다", () => {
    const s = state(entry("a", { content: "쓰던 글" }), entry("c", { content: "쓰던 글 2" }));
    const next = appReducer(s, { type: "entries/replaceDates", payload: { targets: [target], entries: [entry("a", { content: "서버 글" })], keepIds: ["a", "c"] } });
    expect(next.entries.map((e) => e.content)).toEqual(["쓰던 글", "쓰던 글 2"]);
  });
});

describe("entries/merge", () => {
  const merge = (prev: JournalEntry, next: JournalEntry, keepIds?: string[]) =>
    appReducer(state(prev), { type: "entries/merge", payload: { entries: [next], keepIds } }).entries[0];

  it("보통은 서버 값, 저장 전 글이 있으면 제목과 본문만 화면 것", () => {
    expect(merge(entry("a"), entry("a", { content: "서버 글" })).content).toBe("서버 글");
    const kept = merge(entry("a", { content: "쓰던 글" }), entry("a", { content: "서버 글", folderId: "f1" }), ["a"]);
    expect(kept).toMatchObject({ content: "쓰던 글", folderId: "f1" });
  });

  it("요약 본문은 지키되, 만드는 중이던 요약이 끝났으면 새 글을 받는다", () => {
    const sum = (status: JournalEntry["status"], content: string) => entry("s", { isSummary: true, status, content });
    expect(merge(sum("completed", "고친 글"), sum("completed", "AI 원본")).content).toBe("고친 글");
    expect(merge(sum("in_progress", "옛 글"), sum("completed", "새 글")).content).toBe("새 글");
  });
});

it("entries/remove 는 그 회고만 뺀다", () => {
  expect(appReducer(state(entry("a"), entry("b")), { type: "entries/remove", payload: { ids: ["a"] } }).entries.map((e) => e.id)).toEqual(["b"]);
});

it("entries/merge 는 읽는 사이 지운 회고를 되살리지 않는다", () => {
  const next = appReducer(state(entry("a")), { type: "entries/merge", payload: { entries: [entry("a"), entry("gone")], keepIds: ["gone"] } });
  expect(next.entries.map((e) => e.id)).toEqual(["a"]);
});

it("todo/replaceDates: 읽는 사이 id 가 바뀐 반복 할 일은 남고, 지운 할 일은 돌아오지 않는다", () => {
  const todo = (id: string) => ({ id, title: id, dateKey: "2026-12-20" }) as AppState["todos"][number];
  const s = { todos: [todo("real")] } as unknown as AppState;
  // 응답은 바뀌기 전 가상 회차(virtual)와 그사이 지운 것(removed)을 아직 담고 있다
  const next = appReducer(s, {
    type: "todo/replaceDates",
    payload: { dateKeys: ["2026-12-20"], todos: [todo("virtual"), todo("removed"), todo("b")], keepIds: ["virtual", "real", "removed"] },
  });
  expect(next.todos.map((t) => t.id)).toEqual(["real", "b"]);
});
