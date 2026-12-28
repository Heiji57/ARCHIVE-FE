import { describe, expect, it } from "vitest";
import { readChatMessage } from "./chat";
import { readServerChange } from "./notifications";

describe("readChatMessage", () => {
  it("이 메신저의 성공·실패만 받는다", () => {
    expect(readChatMessage({ type: "chat_connected", provider: "discord" }, "discord")).toEqual({ ok: true });
    expect(readChatMessage({ type: "chat_error", provider: "discord", error: "CHAT_ACCOUNT_ALREADY_LINKED" }, "discord")).toEqual({
      ok: false,
      error: "CHAT_ACCOUNT_ALREADY_LINKED",
    });
  });
  it("다른 메신저나 다른 팝업의 메시지는 무시한다", () => {
    expect(readChatMessage({ type: "chat_connected", provider: "slack" }, "discord")).toBeNull();
    expect(readChatMessage({ type: "calendar_connected" }, "discord")).toBeNull();
    expect(readChatMessage(null, "discord")).toBeNull();
  });
});

describe("readServerChange", () => {
  it("changed 이벤트에서 날짜와 할 일을 읽고, 회고가 있으면 표시한다", () => {
    expect(readServerChange({ resource: "changed", dateKeys: ["2026-12-29"], todoIds: ["t1"], entryIds: [] })).toEqual({
      dateKeys: ["2026-12-29"],
      todoIds: ["t1"],
      entries: false,
    });
    expect(readServerChange({ resource: "changed", dateKeys: ["2026-12-28"], entryIds: ["e1"] })?.entries).toBe(true);
  });
  it("알림과 캘린더 이벤트는 건드리지 않는다", () => {
    expect(readServerChange({ id: "n1", resource: "summary" })).toBeNull();
    expect(readServerChange({ id: "x", resource: "todo", todo_id: "t1" })).toBeNull();
    expect(readServerChange({ type: "timeout" })).toBeNull();
  });
});
