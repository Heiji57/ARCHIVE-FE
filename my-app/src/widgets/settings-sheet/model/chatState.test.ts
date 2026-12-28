import { describe, expect, it } from "vitest";
import type { ChatConnection } from "@/shared/api";
import { applyPatch, chatCardState, mergePatch } from "./chatState";
import { visibleRows } from "./sections";

const base: ChatConnection = {
  provider: "discord",
  available: true,
  connected: false,
  status: "off",
  accountName: null,
  schedule: { enabled: true, leadMinutes: 10 },
  freeSlot: { enabled: true },
  retro: { enabled: true, at: "21:30" },
  lastSentAt: null,
};

describe("chatCardState", () => {
  it("읽는 중, 실패, 준비 중, 연결 전후를 나눈다", () => {
    expect(chatCardState("loading", undefined)).toBe("checking");
    expect(chatCardState("error", undefined)).toBe("error");
    expect(chatCardState("ready", undefined)).toBe("soon");
    expect(chatCardState("ready", { ...base, available: false })).toBe("soon");
    expect(chatCardState("ready", base)).toBe("off");
    expect(chatCardState("ready", { ...base, connected: true, status: "ok" })).toBe("ok");
    expect(chatCardState("ready", { ...base, connected: true, status: "blocked" })).toBe("blocked");
  });
  it("서버 설정이 빠져도 연결한 것은 해제할 수 있게 연결됨으로 보인다", () => {
    expect(chatCardState("ready", { ...base, available: false, connected: true, status: "ok" })).toBe("ok");
  });
});

describe("mergePatch / applyPatch", () => {
  it("같은 묶음의 다른 필드를 잃지 않는다", () => {
    expect(mergePatch({ retro: { at: "20:00" } }, { retro: { enabled: false } })).toEqual({ retro: { at: "20:00", enabled: false } });
    expect(mergePatch({ schedule: { leadMinutes: 0 } }, { freeSlot: { enabled: false } })).toEqual({
      schedule: { leadMinutes: 0 },
      freeSlot: { enabled: false },
    });
  });
  it("그 메신저에만 적용한다", () => {
    const [d, s] = applyPatch([base, { ...base, provider: "slack" }], "discord", { schedule: { leadMinutes: 0 } });
    expect(d.schedule).toEqual({ enabled: true, leadMinutes: 0 });
    expect(s.schedule.leadMinutes).toBe(10);
  });
});

describe("연동 섹션", () => {
  const vis = { demo: false, github: false, calendar: false, discord: false };
  it("Discord 알림 줄은 연결했을 때만 있다", () => {
    expect(visibleRows("link", vis).map((r) => r.id)).toEqual(["github", "gcal", "discord", "slack"]);
    expect(visibleRows("link", { ...vis, discord: true }).map((r) => r.id)).toContain("dcRetro");
  });
});
