import { describe, expect, it } from "vitest";
import { describeToolCalls, needsYear } from "./toolCalls";

const call = (name: string, args: unknown = {}, ok = true) => ({ name, args, ok });
const row = (over: object) => ({ tool: null, range: null, date: null, retroType: null, query: null, count: null, summaryType: null, failed: false, ...over });

describe("describeToolCalls", () => {
  it("기간과 검색어를 뽑는다", () => {
    expect(
      describeToolCalls([call("list_todos", { from: "2026-12-21", to: "2026-12-27" }), call("search_todos", { q: "발표" })]),
    ).toEqual([
      row({ tool: "list_todos", range: ["2026-12-21", "2026-12-27"] }),
      row({ tool: "search_todos", query: "발표" }),
    ]);
  });

  it("회고 도구는 날짜와 종류, 제안 도구는 건수를 뽑는다", () => {
    expect(
      describeToolCalls([
        call("read_retro", { date: "2026-12-21", type: "daily" }),
        call("propose_summary", { summary: "s", type: "annual", date: "2026-12-21" }),
        call("propose_todos", { summary: "s", items: [{}, {}] }),
        call("ask_retro_questions", { questions: [{}, {}, {}] }),
      ]),
    ).toEqual([
      row({ tool: "read_retro", date: "2026-12-21", retroType: "daily" }),
      row({ tool: "propose_summary", date: "2026-12-21", summaryType: "annual" }),
      row({ tool: "propose_todos", count: 2 }),
      row({ tool: "ask_retro_questions", count: 3 }),
    ]);
  });

  it("AI 요약의 type 은 회고 종류가 아니다", () => {
    expect(
      describeToolCalls([call("list_summaries", { from: "2026-12-01", to: "2026-12-27", type: "weekly" })]),
    ).toEqual([row({ tool: "list_summaries", range: ["2026-12-01", "2026-12-27"] })]);
  });

  it("AI 요약 제안은 주간·월간·연간을 구분하고, 모르는 값은 버린다", () => {
    const propose = (type: string) => call("propose_summary", { type, date: "2026-12-21" });
    expect(describeToolCalls([propose("weekly"), propose("monthly"), propose("daily")]).map((r) => r.summaryType)).toEqual([
      "weekly", "monthly", null,
    ]);
  });

  it("ID 같은 내부 값은 내보내지 않는다", () => {
    expect(describeToolCalls([call("read_summary", { id: "sum_01" })])).toEqual([row({ tool: "read_summary" })]);
  });

  it("실패를 표시한다", () => {
    expect(describeToolCalls([call("list_commits", {}, false)])).toEqual([row({ tool: "list_commits", failed: true })]);
  });

  it("모르는 이름, 잘못된 모양은 기타(null)로 본다", () => {
    expect(describeToolCalls([call("toString"), null, "x", { args: { from: 1 } }])).toEqual([
      row({}), // toString
      row({}), // null 과 "x" 는 같은 빈 호출
      row({}), // 이름 없는 호출
    ]);
  });

  it("모양이 틀린 인자는 버린다(모델이 만든 값)", () => {
    expect(
      describeToolCalls([call("list_todos", { from: "어제", to: 3 }), call("search_todos", null), call("propose_todos", { items: "x" })]),
    ).toEqual([row({ tool: "list_todos" }), row({ tool: "search_todos" }), row({ tool: "propose_todos" })]);
  });

  it("똑같은 호출은 한 번만", () => {
    expect(describeToolCalls([call("list_tags"), call("list_tags")])).toEqual([row({ tool: "list_tags" })]);
  });

  it("인자가 다른 호출은 보이는 글이 같아도 따로 둔다", () => {
    const propose = (a: string, b: string) => call("propose_todos", { items: [{ title: a }, { title: b }] });
    expect(describeToolCalls([propose("a", "b"), propose("c", "d")])).toEqual([
      row({ tool: "propose_todos", count: 2 }),
      row({ tool: "propose_todos", count: 2 }),
    ]);
  });

  it("올해가 아닌 날짜에만 연도를 붙인다", () => {
    expect([needsYear("2025-12-28", 2026), needsYear("2026-12-28", 2026)]).toEqual([true, false]);
  });
});
