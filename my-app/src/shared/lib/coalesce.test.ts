import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCoalescingQueue } from "./coalesce";

type Patch = { content?: string };

describe("coalesce settle", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { setTimeout, clearTimeout });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("대기 중인 것이 없으면 바로 끝난다", async () => {
    const send = vi.fn(() => Promise.resolve());
    const q = createCoalescingQueue<Patch>({ delayMs: 1000, send });
    await expect(q.settle("e1")).resolves.toBe(true);
    expect(send).not.toHaveBeenCalled();
  });

  it("기다리지 않고 보낸 뒤 전송이 끝나야 끝난다", async () => {
    let finish = () => {};
    const send = vi.fn(() => new Promise<void>((r) => (finish = r)));
    const q = createCoalescingQueue<Patch>({ delayMs: 1000, send });
    q.enqueue("e1", { content: "a" });
    const done = vi.fn();
    void q.settle("e1").then(done);
    expect(send).toHaveBeenCalledWith("e1", { content: "a" });
    await vi.advanceTimersByTimeAsync(0);
    expect(done).not.toHaveBeenCalled();
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toHaveBeenCalledWith(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("보내는 중에 쌓인 변경까지 보낸 뒤 끝난다", async () => {
    const finish: Array<() => void> = [];
    const send = vi.fn(() => new Promise<void>((r) => finish.push(r)));
    const q = createCoalescingQueue<Patch>({ delayMs: 1000, send });
    q.enqueue("e1", { content: "a" });
    q.flush("e1");
    q.enqueue("e1", { content: "ab" });
    const done = vi.fn();
    void q.settle("e1").then(done);
    finish[0]();
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenLastCalledWith("e1", { content: "ab" });
    expect(done).not.toHaveBeenCalled();
    finish[1]();
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toHaveBeenCalledWith(true);
  });

  it("저장에 실패하면 false, 다음 저장이 되면 다시 true", async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue(undefined);
    const q = createCoalescingQueue<Patch>({ delayMs: 1000, send });
    q.enqueue("e1", { content: "a" });
    await expect(q.settle("e1")).resolves.toBe(false);
    q.enqueue("e1", { content: "b" });
    await expect(q.settle("e1")).resolves.toBe(true);
  });

  it("저장에 실패한 변경은 남겨 두고 다음 settle 때 다시 보낸다", async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error("x")).mockRejectedValueOnce(new Error("x")).mockResolvedValue(undefined);
    const q = createCoalescingQueue<Patch>({ delayMs: 1000, send });
    q.enqueue("e1", { content: "a" });
    await expect(q.settle("e1")).resolves.toBe(false);
    expect(q.hasUnsaved("e1")).toBe(true); // 서버 값으로 덮으면 안 된다
    await expect(q.settle("e1")).resolves.toBe(false); // 다시 눌러도 그냥 지나가지 않는다
    await expect(q.settle("e1")).resolves.toBe(true);
    expect(send).toHaveBeenCalledTimes(3);
    expect(send).toHaveBeenLastCalledWith("e1", { content: "a" });
    expect(q.hasUnsaved("e1")).toBe(false);
  });

  it("실패한 뒤 새로 고친 값이 저장되면 옛 값을 다시 보내지 않는다", async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue(undefined);
    const q = createCoalescingQueue<Patch>({ delayMs: 1000, send });
    q.enqueue("e1", { content: "a" });
    await q.settle("e1");
    q.enqueue("e1", { content: "b" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(q.hasUnsaved("e1")).toBe(false);
    await expect(q.settle("e1")).resolves.toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("cancel 은 실패해 남은 변경도 버린다", async () => {
    const send = vi.fn().mockRejectedValue(new Error("x"));
    const q = createCoalescingQueue<Patch>({ delayMs: 1000, send });
    q.enqueue("e1", { content: "a" });
    await q.settle("e1");
    q.cancel("e1");
    expect(q.hasUnsaved("e1")).toBe(false);
  });

  it("새 값을 보내는 중이면 앞서 실패한 옛 값을 다시 보내지 않는다", async () => {
    let finish = () => {};
    const send = vi
      .fn()
      .mockRejectedValueOnce(new Error("x"))
      .mockImplementationOnce(() => new Promise<void>((r) => (finish = r)))
      .mockResolvedValue(undefined);
    const q = createCoalescingQueue<Patch>({ delayMs: 1000, send });
    q.enqueue("e1", { content: "옛 글" });
    await vi.advanceTimersByTimeAsync(1000);
    q.enqueue("e1", { content: "새 글" });
    await vi.advanceTimersByTimeAsync(1000);
    const done = q.settle("e1");
    finish();
    await expect(done).resolves.toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith("e1", { content: "새 글" });
  });

  it("취소한 전송이 나중에 실패해도 남기지 않는다", async () => {
    let fail = () => {};
    const send = vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => (fail = () => r(new Error("x")))));
    const q = createCoalescingQueue<Patch>({ delayMs: 1000, send });
    q.enqueue("e1", { content: "a" });
    q.flush("e1");
    q.cancel("e1");
    fail();
    await vi.advanceTimersByTimeAsync(0);
    expect(q.hasUnsaved("e1")).toBe(false);
    await expect(q.settle("e1")).resolves.toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("changedSince: 읽는 사이에 고쳤거나 저장이 끝났는지", async () => {
    const send = vi.fn(() => Promise.resolve());
    const q = createCoalescingQueue<Patch>({ delayMs: 1000, send });
    const before = q.mark();
    expect(q.changedSince("e1", before)).toBe(false);
    q.enqueue("e1", { content: "a" });
    const during = q.mark(); // 고친 뒤, 저장되기 전에 읽기 시작
    await q.settle("e1");
    expect(q.hasUnsaved("e1")).toBe(false);
    expect(q.changedSince("e1", before)).toBe(true);
    expect(q.changedSince("e1", during)).toBe(true);
    expect(q.changedSince("e1", q.mark())).toBe(false);
    expect(q.changedSince("e2", before)).toBe(false);
  });

  it("heldSince: 읽는 사이 고치거나 지우거나 id 가 바뀐 것까지", async () => {
    const q = createCoalescingQueue<Patch>({ delayMs: 1000, send: () => Promise.resolve() });
    q.enqueue("old", { content: "a" });
    await q.settle("old");
    const since = q.mark();
    expect(q.heldSince(since)).toEqual([]);
    q.enqueue("edited", { content: "a" });
    q.cancel("removed");
    q.touch("newId");
    expect(q.heldSince(since).sort()).toEqual(["edited", "newId", "removed"]);
  });
});
