import { describe, expect, it } from "vitest";
import { createWriteQueue } from "./writeQueue";

const tick = () => new Promise((r) => setTimeout(r));
function setup() {
  const log: string[] = [];
  const s = { epoch: 0 };
  const q = createWriteQueue(() => s.epoch);
  q.listen({ onError: () => log.push("error"), onIdle: () => log.push("idle") });
  const gate = (name: string) => {
    let ok!: () => void;
    let no!: () => void;
    const p = new Promise<void>((a, b) => {
      ok = a;
      no = () => b(new Error());
    });
    q.push(() => (log.push(name), p), () => log.push(`${name}:done`));
    return { ok, no };
  };
  return { log, s, q, gate };
}

describe("createWriteQueue", () => {
  it("차례대로 하나씩 보내고 다 끝나면 한 번만 다시 읽는다", async () => {
    const { log, q, gate } = setup();
    const a = gate("a");
    const b = gate("b");
    expect(log).toEqual(["a"]);
    a.ok();
    await tick();
    expect(log).toEqual(["a", "a:done", "b"]);
    b.ok();
    await tick();
    expect(log).toEqual(["a", "a:done", "b", "b:done", "idle"]);
    expect(q.busy()).toBe(false);
  });

  it("하나가 실패하면 뒤 요청은 보내지 않는다", async () => {
    const { log, gate } = setup();
    const a = gate("a");
    gate("b");
    a.no();
    await tick();
    expect(log).toEqual(["a", "error", "idle"]);
  });

  it("세션이 바뀌면 남은 요청을 새 계정으로 보내지 않는다", async () => {
    const { log, s, gate } = setup();
    const a = gate("a");
    gate("b");
    s.epoch = 1;
    a.ok();
    await tick();
    expect(log).toEqual(["a", "idle"]);
  });
});
