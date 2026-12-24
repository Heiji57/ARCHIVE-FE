import { describe, expect, it } from "vitest";
import { parseStreamEvent, toProposal } from "./ai";

type Raw = Parameters<typeof toProposal>[0];
const raw = (over: Record<string, unknown> = {}, item: Record<string, unknown> = {}): Raw =>
  ({
    id: "p1", kind: "add", summary: "s", status: "pending", conversationId: "c", undoable: true,
    provenance: { tainted: false, confirmRequired: false, sources: [], flagged: 0, unattended: false },
    items: [{ key: "i1", title: "t", before: null, after: { date_key: "2026-12-21" }, clash: [], ...item }],
    ...over,
  }) as unknown as Raw;

describe("toProposal", () => {
  it.each(["todo_delete", "retro_delete", "tag_delete"])("%s: after null 을 그대로 둔다", (kind) => {
    const p = toProposal(raw({ kind }, { before: { name: "운동", count: 2 }, after: null, entryId: "e1" }));
    expect(p.kind).toBe(kind);
    expect(p.items[0].after).toBeNull();
    expect(p.items[0].entryId).toBe("e1");
  });
  it("summary_generate: 되돌릴 수 없고 요약 id 를 꺼낸다", () => {
    const p = toProposal(raw({ kind: "summary_generate", undoable: false, status: "applied", applied: { i1: { summary_id: "s9" } } }, { undoable: false }));
    expect([p.kind, p.undoable, p.items[0].undoable, p.applied?.i1.summaryId]).toEqual(["summary_generate", false, false, "s9"]);
  });
  it("새 필드가 없는 옛 모양", () => {
    const old = { id: "p", kind: "move", summary: "", status: "applied", provenance: { tainted: true }, items: [{ key: "i1", title: "t", after: {} }] };
    const p = toProposal(old as unknown as Raw);
    expect(p.undoable).toBe(true);
    expect(p.items[0]).toMatchObject({ undoable: true, effects: [], clash: [], entryId: null, before: null });
    expect(p.provenance).toMatchObject({ tainted: true, confirmRequired: true, sources: [] });
    expect(p.applied).toBeNull();
  });
  it("confirmRequired 가 있으면 tainted 보다 먼저", () => {
    const p = toProposal(raw({ provenance: { tainted: true, confirmRequired: false, sources: ["github"], flagged: 0, unattended: false } }));
    expect(p.provenance.confirmRequired).toBe(false);
  });
  it("모르는 종류는 null", () => expect(toProposal(raw({ kind: "teleport" })).kind).toBeNull());
  it("적용한 회고 id 를 읽는다", () => {
    const id = (entry_id: unknown) => toProposal(raw({ applied: { i1: { entry_id, created: true } } })).applied?.i1.entryId;
    expect([id("e9"), id(null), id(3)]).toEqual(["e9", null, null]);
  });
  it("적용해 만든 할 일 id 를 읽는다", () => {
    expect(toProposal(raw({ applied: { i1: { todo_id: "t9", created: true } } })).applied?.i1.todoId).toBe("t9");
  });
  it("GitHub 주소만 링크로 남긴다", () => {
    const url = (html_url: string) => toProposal(raw({ applied: { i1: { html_url } } })).applied?.i1.htmlUrl;
    expect(url("https://github.com/a/b/blob/main/x.md")).toBe("https://github.com/a/b/blob/main/x.md");
    expect(url("https://github.com.evil.io/x")).toBeNull();
    expect(url("javascript:alert(1)")).toBeNull();
    expect(url("http://github.com/a")).toBeNull();
  });
});

describe("parseStreamEvent questions", () => {
  const interview = {
    id: "intv_1", round: 1,
    retros: [{ date: "2026-12-21", type: "daily", mode: "create" }],
    questions: [{ id: "q1", date: "2026-12-21", type: "daily", section: "배운 것", question: "?", kind: "scale", options: [] }],
  };
  it("정상", () => expect(parseStreamEvent({ type: "questions", replyTo: "m1", interview })).toEqual({ type: "questions", replyTo: "m1", interview }));
  it("깨진 모양은 버린다", () => {
    expect(parseStreamEvent({ type: "questions", replyTo: "m1" })).toBeNull();
    expect(parseStreamEvent({ type: "questions", interview: { ...interview, questions: [{ id: "q1" }] } })).toBeNull();
  });
});
