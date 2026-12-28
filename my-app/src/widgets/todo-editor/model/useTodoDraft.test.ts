import { describe, expect, it } from "vitest";
import { applyDraftPatch, draftFromDefaults } from "./useTodoDraft";

describe("draftFromDefaults", () => {
  it("날짜를 안 주면 오늘, 시간은 시작이 있을 때만", () => {
    expect(draftFromDefaults({}, "2026-11-03", "me")).toMatchObject({
      dateKey: "2026-11-03",
      startTime: null,
      endTime: null,
      status: "not-start",
      calendarId: "me",
    });
    expect(draftFromDefaults({ dateKey: "2026-11-05", startTime: "14:00", endTime: "15:00" }, "2026-11-03", "me")).toMatchObject({
      dateKey: "2026-11-05",
      startTime: "14:00",
      endTime: "15:00",
    });
    expect(draftFromDefaults({ endTime: "15:00" }, "2026-11-03", "me").endTime).toBeNull();
  });
});

describe("applyDraftPatch", () => {
  const d = draftFromDefaults({}, "2026-11-03", "me");

  it("날짜를 마감일 뒤로 옮기면 마감일을 지운다", () => {
    const withDue = applyDraftPatch(d, { dueDate: "2026-11-06" });
    expect(applyDraftPatch(withDue, { dateKey: "2026-11-05" }).dueDate).toBe("2026-11-06");
    expect(applyDraftPatch(withDue, { dateKey: "2026-11-07" }).dueDate).toBeNull();
  });

  it("날짜를 옮기면 반복 규칙을 새 날짜에 맞추고, 지난 종료일은 지운다", () => {
    const base = { interval: 1, until: null };
    const monthly = applyDraftPatch(d, { rule: { ...base, unit: "month", monthWeek: 1 } });
    expect(applyDraftPatch(monthly, { dateKey: "2026-11-10" }).rule?.monthWeek).toBe(2);
    const until = applyDraftPatch(d, { rule: { ...base, unit: "day", until: "2026-11-08" } });
    expect(applyDraftPatch(until, { dateKey: "2026-11-05" }).rule?.until).toBe("2026-11-08");
    expect(applyDraftPatch(until, { dateKey: "2026-11-09" }).rule?.until).toBeNull();
  });
});
