import { describe, expect, it } from "vitest";
import { foldSame, lineDiff } from "./lineDiff";

const show = (a: string, b: string) => lineDiff(a, b)?.map((r) => ({ same: " ", add: "+", del: "-" })[r.type] + r.text);

describe("lineDiff", () => {
  it("추가", () => expect(show("a\nc", "a\nb\nc")).toEqual([" a", "+b", " c"]));
  it("삭제", () => expect(show("a\nb\nc", "a\nc")).toEqual([" a", "-b", " c"]));
  it("바꿈은 뺀 줄 다음에 더한 줄", () => expect(show("a\nb\nc", "a\nx\nc")).toEqual([" a", "-b", "+x", " c"]));
  it("같음", () => expect(show("a\nb", "a\nb")).toEqual([" a", " b"]));
  it("빈 글", () => {
    expect(show("", "")).toEqual([]);
    expect(show("", "a")).toEqual(["+a"]);
    expect(show("a", "")).toEqual(["-a"]);
  });
  it("줄바꿈 방식만 다르면 같은 글", () => expect(show("a\r\nb", "a\nb")).toEqual([" a", " b"]));
  it("줄 수의 곱이 100만을 넘으면 null", () => {
    const n = (k: number) => Array.from({ length: k }, (_, i) => String(i)).join("\n");
    expect(lineDiff(n(1000), n(1000))).not.toBeNull();
    expect(lineDiff(n(1001), n(1000))).toBeNull();
  });
});

it("foldSame: 바뀐 줄 앞뒤 2줄만 남긴다", () => {
  const rows = lineDiff("1\n2\n3\n4\n5\n6\n7\n8", "1\n2\n3\n4\nX\n5\n6\n7\n8")!;
  expect(foldSame(rows).map((r) => (r.type === "skip" ? `…${r.n}` : r.text))).toEqual(["…2", "3", "4", "X", "5", "6", "…2"]);
  expect(foldSame(lineDiff("a\nb", "a\nb")!)).toEqual([{ type: "skip", n: 2 }]);
});
