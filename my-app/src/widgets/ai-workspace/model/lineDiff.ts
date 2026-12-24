/** 줄 단위 비교(LCS). 회고 고치기 제안이 무엇을 바꾸는지 보여 준다. */
export type DiffRow = { type: "same" | "add" | "del"; text: string };
export type DiffView = DiffRow | { type: "skip"; n: number };

/** 양쪽 줄 수의 곱이 이보다 크면 비교하지 않는다(호출부가 이전/이후를 접어서 보인다). */
export const DIFF_LIMIT = 1_000_000;

const linesOf = (s: string) => (s === "" ? [] : s.replace(/\r\n?/g, "\n").split("\n"));

/** 비교 결과. 글이 너무 크면 null. */
export function lineDiff(before: string, after: string): DiffRow[] | null {
  const a = linesOf(before);
  const b = linesOf(after);
  if (a.length * b.length > DIFF_LIMIT) return null;
  const w = b.length + 1;
  // len[i*w+j] = a[i..] 와 b[j..] 의 가장 긴 공통 줄 수
  const len = new Uint32Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      len[i * w + j] =
        a[i] === b[j] ? len[(i + 1) * w + j + 1] + 1 : Math.max(len[(i + 1) * w + j], len[i * w + j + 1]);
    }
  }
  const out: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ type: "same", text: a[i] });
      i++;
      j++;
    } else if (i < a.length && (j >= b.length || len[(i + 1) * w + j] >= len[i * w + j + 1])) {
      out.push({ type: "del", text: a[i++] });
    } else {
      out.push({ type: "add", text: b[j++] });
    }
  }
  return out;
}

/** 바뀐 줄 앞뒤 context 줄만 남기고 나머지 같은 줄은 "N줄 같음" 하나로. */
export function foldSame(rows: DiffRow[], context = 2): DiffView[] {
  const near = rows.map((r) => r.type !== "same");
  const keep = rows.map((_, i) => near.slice(Math.max(0, i - context), i + context + 1).some(Boolean));
  const out: DiffView[] = [];
  rows.forEach((r, i) => {
    if (keep[i]) {
      out.push(r);
      return;
    }
    const last = out[out.length - 1];
    if (last?.type === "skip") last.n++;
    else out.push({ type: "skip", n: 1 });
  });
  return out;
}
