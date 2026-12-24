import { describe, expect, it } from "vitest";
import { parseInterview } from "@/entities/ai/lib/interview";
import type { AiInterviewQuestion, AiMessage, AiRetroInterview } from "@/entities/ai/model/types";
import { groupExchanges, openInterview, settledIndex } from "./exchanges";
import { buildAnswers, groupQuestions, interviewStatus } from "./interview";
import type { AiTurn } from "./useAiChat";

const q = (id: string, over: Partial<AiInterviewQuestion> = {}): AiInterviewQuestion => ({
  id, date: "2026-12-21", type: "daily", section: "배운 것", question: "?", kind: "text", options: [], ...over,
});
const iv = (id = "intv_1", questions = [q("q1")]): AiRetroInterview => ({
  id, round: 1, retros: [{ date: "2026-12-21", type: "daily", mode: "create" }], questions,
});
const msg = (id: string, role: AiMessage["role"], over: Partial<AiMessage> = {}): AiMessage => ({
  id, role, content: id, toolCalls: [], createdAt: "", interview: null, retroInterview: null, ...over,
});
const turn = (userMessageId: string, over: Partial<AiTurn> = {}): AiTurn => ({
  userMessageId, steps: [], text: "", proposals: [], interview: null, errorCode: null, ...over,
});

describe("interviewStatus", () => {
  const asked = [msg("u1", "user"), msg("a1", "assistant", { interview: iv() })];
  it("마지막 질문은 답할 수 있다", () => {
    expect(interviewStatus(asked, "intv_1")).toEqual({ kind: "open" });
  });
  it("아직 저장된 메시지에 없는 질문도 답할 수 있다", () => {
    expect(interviewStatus([msg("u1", "user")], "intv_1")).toEqual({ kind: "open" });
  });
  it("같은 id 로 답한 메시지가 있으면 답함", () => {
    const reply = { id: "intv_1", answers: { q1: "x" }, skip: false };
    expect(interviewStatus([...asked, msg("u2", "user", { retroInterview: reply })], "intv_1")).toEqual({ kind: "answered", reply });
  });
  it("다른 이야기를 했거나 다른 카드에 답했으면 지나감", () => {
    expect(interviewStatus([...asked, msg("u2", "user")], "intv_1").kind).toBe("passed");
    const other = { id: "intv_2", answers: {}, skip: true };
    expect(interviewStatus([...asked, msg("u2", "user", { retroInterview: other })], "intv_1").kind).toBe("passed");
  });
});

describe("buildAnswers", () => {
  const card = iv("i", [
    q("text"), q("blank"), q("pick", { kind: "choice", options: ["뿌듯함"] }), q("own", { kind: "choice", options: ["뿌듯함"] }),
    q("ownBlank", { kind: "choice" }), q("score", { kind: "scale" }), q("skip"), q("skipScore", { kind: "scale" }), q("none"),
  ]);
  it("빈 답·건너뛴 질문은 빼고 점수는 숫자로 보낸다", () => {
    expect(
      buildAnswers(card, {
        text: { text: "  TTL  " },
        blank: { text: "   " },
        pick: { choice: "뿌듯함", text: "쓰다 만 글" },
        own: { choice: "뿌듯함", custom: true, text: "그냥 그래요" },
        ownBlank: { custom: true, text: "" },
        score: { scale: 4 },
        skip: { text: "적었지만", skipped: true },
        skipScore: { scale: 2, skipped: true },
      }),
    ).toEqual({ text: "TTL", pick: "뿌듯함", own: "그냥 그래요", score: 4 });
  });
  it("답이 없으면 빈 객체", () => expect(buildAnswers(card, {})).toEqual({}));
  it("1000자까지만", () => expect(buildAnswers(iv(), { q1: { text: "가".repeat(1200) } }).q1).toHaveLength(1000));
});

it("groupQuestions: 날짜·종류별로 묶고 질문 없는 회고를 따로 둔다", () => {
  const card: AiRetroInterview = {
    ...iv("i", [q("a"), q("b", { date: "2026-12-15", type: "weekly" }), q("c")]),
    retros: [
      { date: "2026-12-21", type: "daily", mode: "edit" },
      { date: "2026-12-15", type: "weekly", mode: "create" },
      { date: "2026-12-19", type: "daily", mode: "create" },
    ],
  };
  const { groups, silent } = groupQuestions(card);
  expect(groups.map((g) => [g.retro.type, g.retro.mode, g.questions.map((x) => x.id)])).toEqual([
    ["daily", "edit", ["a", "c"]],
    ["weekly", "create", ["b"]],
  ]);
  expect(silent.map((r) => r.date)).toEqual(["2026-12-19"]);
});

describe("groupExchanges", () => {
  it("스트림 질문이 저장된 메시지로 이어져도 카드는 하나", () => {
    const live = groupExchanges([msg("u1", "user")], [turn("u1", { interview: iv() })]);
    const both = groupExchanges([msg("u1", "user"), msg("a1", "assistant", { interview: iv() })], [turn("u1", { interview: iv() })]);
    const saved = groupExchanges([msg("u1", "user"), msg("a1", "assistant", { interview: iv() })]);
    for (const x of [live, both, saved]) {
      expect(x).toHaveLength(1);
      expect(x[0].key).toBe("u1");
      expect(x[0].interviews.map((i) => i.id)).toEqual(["intv_1"]);
    }
  });
  it("끝난 제안은 진행 중 묶음과 질문 묶음 앞에 붙는다", () => {
    const m = [msg("u1", "user"), msg("a1", "assistant"), msg("u2", "user"), msg("a2", "assistant", { interview: iv() })];
    expect(settledIndex(groupExchanges(m.slice(0, 2)))).toBe(0);
    expect(settledIndex(groupExchanges(m))).toBe(0);
    expect(settledIndex(groupExchanges(m.slice(2)))).toBe(-1);
    expect(settledIndex(groupExchanges([...m.slice(0, 2), msg("u3", "user")], [turn("u3")]))).toBe(0);
    expect(settledIndex(groupExchanges([...m.slice(0, 2), msg("u3", "user")], [turn("u3", { errorCode: "X" })]))).toBe(1);
  });
});

describe("parseInterview", () => {
  const good = iv();
  it("정상", () => expect(parseInterview(good)).toEqual(good));
  it("보낼 수 없이 긴 보기는 뺀다", () => {
    const raw = { ...good, questions: [q("q1", { kind: "choice", options: ["가", "나".repeat(1001)] })] };
    expect(parseInterview(raw)?.questions[0].options).toEqual(["가"]);
  });
  it.each([
    ["null", null],
    ["id 없음", { ...good, id: "" }],
    ["질문 없음", { ...good, questions: [] }],
    ["모르는 질문 종류", { ...good, questions: [{ ...q("q1"), kind: "slider" }] }],
    ["날짜 모양", { ...good, retros: [{ date: "어제", type: "daily", mode: "create" }] }],
    ["retros 없음", { id: "x", questions: good.questions }],
  ])("%s → null", (_, raw) => expect(parseInterview(raw)).toBeNull());
});

describe("openInterview: 지금 답할 수 있는 질문", () => {
  const asked = [msg("u1", "user"), msg("a1", "assistant", { interview: iv() })];
  const of = (ms: AiMessage[], ts: AiTurn[] = []) => openInterview(groupExchanges(ms, ts), ms)?.id ?? null;
  it("마지막 묶음의 떠 있는 질문", () => expect(of(asked)).toBe("intv_1"));
  it("스트림으로 막 온 질문도", () => expect(of([msg("u1", "user")], [turn("u1", { interview: iv("intv_9") })])).toBe("intv_9"));
  it("답했거나 다른 이야기로 넘어갔으면 없음", () => {
    expect(of([...asked, msg("u2", "user", { retroInterview: { id: "intv_1", answers: {}, skip: true } })])).toBeNull();
    expect(of([...asked, msg("u2", "user")])).toBeNull();
    expect(of([])).toBeNull();
  });
});
