import { describe, expect, it } from "vitest";
import { AI_PROPOSAL_KINDS, type AiProposal, type AiProposalItem } from "@/entities/ai/model/types";
import {
  affectedRetros, affectedTodos, appliedItems, applyKey, confirmPlan, doneKey, provenanceNotice, settleIds, summaryRange, summaryTexts, tagChange,
} from "./proposal";
import { slotItems } from "./slots";

const item = (over: Partial<AiProposalItem> = {}): AiProposalItem => ({
  key: "i1", todoId: null, entryId: null, title: "t", before: null, after: null, clash: [], effects: [], undoable: true, ...over,
});
const prop = (kind: AiProposal["kind"], items: AiProposalItem[] = [item()], prov: Partial<AiProposal["provenance"]> = {}): AiProposal => ({
  id: "p", kind, summary: "", status: "pending", conversationId: null, undoable: true, applied: null, items,
  provenance: { tainted: false, confirmRequired: false, sources: [], flagged: 0, unattended: false, ...prov },
});

describe("경고 창 판단", () => {
  const plan = (tainted: boolean, confirmRequired: boolean) => {
    const p = prop("retro_draft", [item()], { tainted, confirmRequired, sources: ["google_invite"] });
    return [provenanceNotice(p), confirmPlan(p, p.items)?.untrusted ?? null];
  };
  it("false/false: 표시도 창도 없음", () => expect(plan(false, false)).toEqual(["none", null]));
  it("true/false: 카드 안 한 줄만(sources 로 다시 판단하지 않음)", () => expect(plan(true, false)).toEqual(["note", null]));
  it("true/true: 경고 창", () => expect(plan(true, true)).toEqual(["confirm", true]));
  it("409 를 받으면 경고 창", () => {
    const p = prop("add");
    expect(confirmPlan(p, p.items)).toBeNull();
    expect(confirmPlan(p, p.items, true)?.untrusted).toBe(true);
  });
  it("GitHub 보내기는 늘 묻고, 외부 데이터 경고는 한 창에 합친다", () => {
    const items = [item({ after: { repository: "me/log", private: false } })];
    expect(confirmPlan(prop("retro_push", items), items)).toMatchObject({ untrusted: false, push: { repository: "me/log", private: false } });
    expect(confirmPlan(prop("retro_push", items, { tainted: true, confirmRequired: true }), items)).toMatchObject({ untrusted: true, push: {} });
  });
  it("태그 합치기는 고른 항목에 있을 때만", () => {
    const merge = item({ key: "a", after: { name: "x", merge: true } });
    const rename = item({ key: "b", after: { name: "y", merge: false } });
    const p = prop("tag_rename", [merge, rename]);
    expect(confirmPlan(p, [merge, rename])?.merge).toBe(true);
    expect(confirmPlan(p, [rename])).toBeNull();
  });
});

describe("저장을 먼저 끝낼 대상", () => {
  const res = { htmlUrl: null, summaryId: null, todoId: null, entryId: null };
  it("적용 전: 항목의 대상", () => {
    const items = [item({ todoId: "t1" }), item({ key: "i2", entryId: "e1" })];
    expect(settleIds(prop("retro_edit", items), items)).toEqual({ todoIds: ["t1"], entryIds: ["e1"] });
  });
  it("되돌리기: 적용해 새로 만든 회고·할 일도", () => {
    const items = [item(), item({ key: "i2" })];
    const p = { ...prop("add", items), applied: { i1: { ...res, todoId: "t9" }, i2: { ...res, entryId: "e9" } } };
    expect(settleIds(p, items)).toEqual({ todoIds: ["t9"], entryIds: ["e9"] });
  });
  it("요약 다시 만들기: 옛 요약", () => {
    const items = [item({ before: { summary_id: "s1" } })];
    expect(settleIds(prop("summary_generate", items), items).entryIds).toEqual(["s1"]);
  });
});

describe("summary_generate", () => {
  const after = { summary_type: "weekly", from: "2026-12-07", to: "2026-12-13", ongoing: false, remaining: 3 };
  it("처음 만들기: 창 없음", () => {
    const p = prop("summary_generate", [item({ after })]);
    expect(summaryTexts(p)).toEqual({ title: "ai.summary.title", type: "weekly", ongoing: false, remaining: 3 });
    expect(applyKey(p, p.items)).toBe("ai.proposal.apply.summary");
    expect(confirmPlan(p, p.items)).toBeNull();
  });
  it("다시 만들기: 창과 고친 글 경고", () => {
    const again = (edited: boolean) => prop("summary_generate", [item({ before: { summary_id: "s", content: "글", edited }, after })]);
    const p = again(false);
    expect(summaryTexts(p).title).toBe("ai.summary.titleAgain");
    expect(applyKey(p, p.items)).toBe("ai.proposal.apply.summaryAgain");
    expect(confirmPlan(p, p.items)?.regenerate).toEqual({ edited: false });
    expect(confirmPlan(again(true), p.items)?.regenerate).toEqual({ edited: true });
  });
  it("아직 끝나지 않은 기간·연간", () => {
    const p = prop("summary_generate", [item({ after: { ...after, summary_type: "annual", ongoing: true } })]);
    expect(summaryTexts(p)).toMatchObject({ type: "annual", ongoing: true });
  });
  it("기간 이름", () => {
    expect(summaryRange("weekly", "2026-12-07", "2026-12-13", "ko")).toBe("12월 7일 ~ 13일");
    expect(summaryRange("weekly", "2026-11-30", "2026-12-06", "ko")).toBe("11월 30일 ~ 12월 6일");
    expect(summaryRange("monthly", "2026-12-01", "2026-12-31", "ko")).toBe("2026년 12월");
    expect(summaryRange("annual", "2026-01-01", "2026-12-31", "ko")).toBe("2026년");
  });
});

describe("종류별", () => {
  it("추가·옮기기만 일정에 끼워 넣는다", () => {
    const dated = { date_key: "2026-12-21", retro_type: "daily", content: "x" };
    const slotted = AI_PROPOSAL_KINDS.filter((k) => slotItems(prop(k, [item({ before: dated, after: dated })])).length > 0);
    expect(slotted).toEqual(["add", "move"]);
    expect(slotItems(prop(null, [item({ after: dated })]))).toEqual([]);
  });
  it("모르는 종류는 적용 버튼이 없고, 아는 종류는 모두 있다", () => {
    expect(applyKey(prop(null), [item()])).toBeNull();
    for (const k of AI_PROPOSAL_KINDS) expect(applyKey(prop(k), [item()])).toMatch(/^ai\./);
  });
  it("모두 합치기면 합치기 문구", () => {
    const p = prop("tag_rename", [item({ after: { name: "x", merge: true } })]);
    expect([applyKey(p, p.items), doneKey(p)]).toEqual(["ai.proposal.apply.tag_merge", "ai.proposal.done.tag_merge"]);
  });
  it("일부만 적용했으면 적용한 항목만", () => {
    const p = { ...prop("add", [item({ key: "a" }), item({ key: "b" })]), applied: { b: { htmlUrl: null, summaryId: null, todoId: null, entryId: null } } };
    expect(appliedItems(p).map((i) => i.key)).toEqual(["b"]);
  });
});

describe("다시 읽을 대상", () => {
  it("할 일: 옮기기는 두 날짜, 바꾸기는 id 로", () => {
    expect(affectedTodos([item({ todoId: "t1", before: { date_key: "2026-12-21" }, after: { date_key: "2026-12-22" } })])).toEqual({
      dateKeys: ["2026-12-21", "2026-12-22"], todoIds: ["t1"],
    });
    expect(affectedTodos([item({ todoId: "t1", before: { title: "a" }, after: { title: "b" } })])).toEqual({ dateKeys: [], todoIds: ["t1"] });
  });
  it("회고: 주간·지운 회고(after null)도 종류대로", () => {
    expect(
      affectedRetros([
        item({ after: { date_key: "2026-12-15", retro_type: "weekly" } }),
        item({ before: { date_key: "2026-01-01", retro_type: "yearly" } }),
      ]),
    ).toEqual([{ dateKey: "2026-12-15", retroType: "weekly" }, { dateKey: "2026-01-01", retroType: "yearly" }]);
  });
  it("태그 뺀 것·더한 것", () => {
    expect(tagChange(["a", "b"], ["b", "c"])).toEqual({ removed: ["a"], added: ["c"], kept: ["b"] });
    expect(tagChange(null, ["c"])).toEqual({ removed: [], added: ["c"], kept: [] });
  });
});
