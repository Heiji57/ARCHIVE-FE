import { afterEach, expect, it, vi } from "vitest";
import { streamNotifications } from "./notifications";

afterEach(() => vi.unstubAllGlobals());

const run = (fetchMock: () => Promise<Response>) => {
  vi.stubGlobal("fetch", vi.fn(fetchMock));
  const calls: string[] = [];
  return new Promise<string[]>((resolve) => {
    streamNotifications(
      () => calls.push("notification"),
      () => {
        calls.push("close");
        resolve(calls);
      },
      undefined,
      () => calls.push("change"),
      () => calls.push("open"),
    );
  });
};

it("연결되면 첫 이벤트보다 먼저 onOpen 을 부른다", async () => {
  const event = { resource: "changed", dateKeys: ["2027-03-01"], todoIds: [], entryIds: ["entry_1"] };
  const calls = await run(async () => new Response(`data: ${JSON.stringify(event)}\n\n`));
  expect(calls).toEqual(["open", "change", "close"]);
});

it("연결에 실패하면 onOpen 없이 onClose 만 부른다", async () => {
  expect(await run(() => Promise.reject(new TypeError("offline")))).toEqual(["close"]);
  expect(await run(async () => new Response("{}", { status: 503 }))).toEqual(["close"]);
});
