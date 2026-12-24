import { describe, expect, it } from "vitest";
import type { AiInterviewQuestion, AiRetroInterview } from "@/entities/ai/model/types";
import type { InterviewDraft } from "./interview";
import { buildReply, currentQuestion, isSkipCommand, reask, skipRest, spoken, talkRows } from "./interviewTalk";

const q = (id: string, over: Partial<AiInterviewQuestion> = {}): AiInterviewQuestion => ({
  id, date: "2026-12-24", type: "daily", section: "", question: id, kind: "text", options: [], ...over,
});
const iv = (questions: AiInterviewQuestion[], retros: AiRetroInterview["retros"] = [{ date: "2026-12-24", type: "daily", mode: "create" }]): AiRetroInterview => ({
  id: "i", round: 1, retros, questions,
});
const card = iv([q("a"), q("b", { kind: "choice", options: ["뿌듯함", "지침"] }), q("c", { kind: "scale" })]);

describe("spoken: 말한 답을 질문 종류에 맞게", () => {
  it("글", () => expect(spoken(card.questions[0], "  TTL ")).toEqual({ text: "TTL", said: true, skipped: false }));
  it("보기와 같으면 고른 것, 다르면 직접 적은 것", () => {
    expect(spoken(card.questions[1], "지침")).toMatchObject({ choice: "지침", custom: false, said: true });
    expect(spoken(card.questions[1], "그냥 그래요")).toMatchObject({ choice: null, custom: true, text: "그냥 그래요", said: true });
  });
  it("점수는 1~5 정수만", () => {
    expect(spoken(card.questions[2], "4")).toMatchObject({ scale: 4 });
    expect(spoken(card.questions[2], "4점")).toMatchObject({ scale: 4 });
    for (const bad of ["0", "6", "4.5", "좋음", "44"]) expect(spoken(card.questions[2], bad)).toBeNull();
  });
  it("빈 글은 답이 아니다", () => expect(spoken(card.questions[0], "   ")).toBeNull());
});

it("isSkipCommand: 같은 글자의 보기가 있으면 건너뛰기가 아니라 답이다", () => {
  expect(isSkipCommand(card.questions[1], " Skip ", "Skip")).toBe(true);
  expect(isSkipCommand(q("d", { kind: "choice", options: ["Skip", "Run"] }), "Skip", "Skip")).toBe(false);
  expect(isSkipCommand(card.questions[0], "TTL", "Skip")).toBe(false);
});

describe("currentQuestion", () => {
  it("아직 답하지 않은 첫 질문", () => {
    expect(currentQuestion(card, {})?.id).toBe("a");
    expect(currentQuestion(card, { a: { text: "x", said: true } })?.id).toBe("b");
    expect(currentQuestion(card, { a: { skipped: true }, b: { choice: "지침" } })?.id).toBe("c");
  });
  it("적다 만 글은 아직 답이 아니다", () => expect(currentQuestion(card, { a: { text: "쓰는 중" } })?.id).toBe("a"));
  it("모두 끝나면 null", () => {
    expect(currentQuestion(card, { a: { skipped: true }, b: { skipped: true }, c: { scale: 3 } })).toBeNull();
  });
  it("다시 답하면 그 질문으로 돌아가고 적은 글이 남는다", () => {
    const done: InterviewDraft = { a: { text: "x", said: true }, b: { choice: "지침" }, c: { scale: 3 } };
    const back = { ...done, a: reask(card.questions[0], done.a) };
    expect(currentQuestion(card, back)?.id).toBe("a");
    expect(back.a.text).toBe("x");
    for (const [i, id] of [[1, "b"], [2, "c"]] as const)
      expect(currentQuestion(card, { ...done, [id]: reask(card.questions[i], done[id]) })?.id).toBe(id);
  });
});

describe("buildReply", () => {
  it("답한 것만 보내고 skip 은 false", () => {
    expect(buildReply(card, { a: { text: "x", said: true }, b: { skipped: true }, c: { scale: 4 } })).toEqual({
      id: "i", answers: { a: "x", c: 4 }, skip: false,
    });
  });
  it("답이 하나도 없으면 skip", () => {
    expect(buildReply(card, skipRest(card, {}))).toEqual({ id: "i", answers: {}, skip: true });
  });
  it("남은 질문 건너뛰기: 답한 것은 두고, 적다 만 글은 보내지 않는다", () => {
    const next = skipRest(card, { a: { text: "x", said: true }, b: { text: "쓰다 만" } });
    expect(currentQuestion(card, next)).toBeNull();
    expect(buildReply(card, next).answers).toEqual({ a: "x" });
  });
});

describe("talkRows: 어느 회고 이야기인지", () => {
  const show = (x: AiRetroInterview) => talkRows(x, x.questions, "2026-12-24").map((r) => r.retro && `${r.retro.type}|${r.retro.date}`);
  it("오늘 회고 하나면 붙이지 않는다", () => expect(show(card)).toEqual([null, null, null]));
  it("여러 회고면 바뀔 때마다", () => {
    const two = iv([q("a"), q("b"), q("c", { date: "2026-12-14", type: "weekly" })], [
      { date: "2026-12-24", type: "daily", mode: "create" }, { date: "2026-12-14", type: "weekly", mode: "create" },
    ]);
    expect(show(two)).toEqual(["daily|2026-12-24", null, "weekly|2026-12-14"]);
  });
  it("오늘이 아니거나 고치는 회고면 한 번", () => {
    expect(show(iv([q("a", { date: "2026-12-21" }), q("b", { date: "2026-12-21" })], [{ date: "2026-12-21", type: "daily", mode: "create" }]))).toEqual(["daily|2026-12-21", null]);
    expect(show(iv([q("a")], [{ date: "2026-12-24", type: "daily", mode: "edit" }]))).toEqual(["daily|2026-12-24"]);
  });
});
