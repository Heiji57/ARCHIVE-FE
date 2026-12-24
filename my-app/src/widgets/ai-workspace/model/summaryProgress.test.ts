import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SummaryStreamHandlers } from "@/shared/api";
import { watchSummary, type SummaryProgress } from "./summaryProgress";

function rig(statuses: Array<string | null | Error>) {
  const streams: SummaryStreamHandlers[] = [];
  const closed = vi.fn();
  const seen: Array<SummaryProgress | null> = [];
  const status = vi.fn(async () => {
    const s = statuses.shift();
    if (s instanceof Error) throw s;
    return s ?? null;
  });
  const start = (appliedAt: number | null) =>
    watchSummary("s1", appliedAt, (s) => seen.push(s), {
      stream: (_id, h) => {
        streams.push(h);
        return closed;
      },
      status,
      now: () => Date.now(),
    });
  return { streams, closed, seen, status, start };
}
const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("watchSummary", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("만드는 중 → 완료", async () => {
    const r = rig([]);
    r.start(Date.now());
    await tick(4000);
    r.streams[0].onCompleted();
    expect(r.seen).toEqual(["making", "done"]);
    expect(r.status).not.toHaveBeenCalled();
  });
  it("실패", async () => {
    const r = rig([]);
    r.start(Date.now());
    await tick(4000);
    r.streams[0].onFailed?.();
    expect(r.seen).toEqual(["making", "failed"]);
  });
  it("3초 안에 온 완료는 믿지 않고 다시 보고, 아직이면 스트림을 다시 연다", async () => {
    const r = rig(["pending"]);
    r.start(Date.now());
    await tick(500);
    r.streams[0].onCompleted();
    expect(r.seen).toEqual(["making"]);
    await tick(3000);
    expect(r.streams).toHaveLength(2);
    await tick(1000);
    r.streams[1].onCompleted();
    expect(r.seen.at(-1)).toBe("done");
  });
  it("3초 안 오류도 다시 본다", async () => {
    const r = rig(["completed"]);
    r.start(Date.now());
    r.streams[0].onError?.();
    await tick(3000);
    expect(r.seen).toEqual(["making", "done"]);
  });
  it("timeout 은 실패가 아니다", async () => {
    const r = rig(["in_progress"]);
    r.start(Date.now());
    await tick(300_000);
    r.streams[0].onTimeout?.();
    await tick(0);
    expect(r.seen).toEqual(["making", "late"]);
  });
  it("오래 걸린 뒤에도 끝나면 알린다", async () => {
    const r = rig(["in_progress", "in_progress", "completed"]);
    r.start(Date.now());
    await tick(300_000);
    r.streams[0].onTimeout?.();
    await tick(0);
    await tick(60_000);
    expect(r.seen.at(-1)).toBe("late");
    await tick(60_000);
    expect(r.seen.at(-1)).toBe("done");
  });
  it("새로고침 뒤에는 GET 으로 정한다", async () => {
    const done = rig(["completed"]);
    done.start(null);
    await tick(0);
    expect([done.seen, done.streams.length]).toEqual([["done"], 0]);
    const making = rig(["in_progress"]);
    making.start(null);
    await tick(0);
    expect([making.seen, making.streams.length]).toEqual([["making"], 1]);
    const gone = rig([null]);
    gone.start(null);
    await tick(0);
    expect(gone.seen).toEqual([null]);
  });
  it("연결이 계속 끊기면 멈춘다", async () => {
    const r = rig(Array.from({ length: 9 }, () => new Error("x")));
    r.start(null);
    await tick(60_000);
    expect(r.seen).toEqual(["late"]);
    expect(r.status).toHaveBeenCalledTimes(4);
  });
  it("닫으면 스트림을 닫고 더 알리지 않는다", async () => {
    const r = rig(["completed"]);
    const stop = r.start(Date.now());
    r.streams[0].onCompleted();
    stop();
    await tick(10_000);
    expect(r.closed).toHaveBeenCalled();
    expect(r.seen).toEqual(["making"]);
  });
});
