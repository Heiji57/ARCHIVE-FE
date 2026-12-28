/**
 * AI 글의 기본 서식만 읽는다: 굵게, 기울임, 코드, 제목, 목록, 인용, 구분선, 표.
 *  - 링크·이미지·HTML 은 알아보지 않는다 — 쓴 글자가 그대로 남는다(프롬프트 주입 방어).
 *  - 결과는 글자와 종류뿐이다. 주소나 속성을 담는 자리를 만들지 않는다.
 *  - CommonMark 보다 느슨하다: `**"캐시"**를` 처럼 뒤에 조사가 붙어도 굵게로 본다.
 */
export type Inline = string | { type: "strong" | "em"; children: Inline[] } | { type: "code"; text: string };

export interface ListItem {
  text: Inline[];
  children: Block[];
  /** 번호가 하나씩 늘지 않을 때 쓴 번호. */
  value?: number;
}

export type Align = "left" | "center" | "right" | null;

export type Block =
  | { type: "p"; text: Inline[] }
  | { type: "heading"; level: number; text: Inline[] }
  | { type: "quote"; children: Block[] }
  | { type: "list"; ordered: boolean; start: number; items: ListItem[] }
  | { type: "code"; text: string }
  | { type: "table"; align: Align[]; head: Inline[][]; rows: Inline[][][] }
  | { type: "hr" };

/** 겹친 서식·인용·목록을 여기까지만 읽는다(일부러 깊게 겹친 글이 화면을 멈추지 않게). */
const MAX_DEPTH = 6;

const URL_START = /^https?:\/\/[!-;=?-_a-{}~]+/i;
/** `s[at]` 에서 시작하는 주소. 끝에 붙은 닫는 표시와 문장 부호는 뺀다. */
function urlAt(s: string, at: number): string {
  if (s[at] !== "h" && s[at] !== "H") return "";
  const url = URL_START.exec(s.slice(at, at + 2048))?.[0] ?? "";
  let n = url.length;
  while (n > 0 && "*_.,;:!?)]'\"".includes(url[n - 1])) n -= 1;
  return url.slice(0, n);
}
const ASCII_WORD = /[A-Za-z0-9]/;
const ESCAPABLE = /[\\`*_#>+\-.!()[\]~|]/;
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c);
const isWord = (c: string | undefined) => c !== undefined && ASCII_WORD.test(c);
/** 여는 표시 앞이 글자나 숫자면 이름·수식의 일부로 본다(`회의_자료_최종`, `가로*세로`). */
const isLetter = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
const isDigit = (c: string | undefined) => c !== undefined && /\d/.test(c);

const runLength = (s: string, at: number) => {
  let n = 0;
  while (s[at + n] === s[at]) n += 1;
  return n;
};

/** 닫는 표시가 뒤에 없다고 이미 확인한 것. 여는 표시마다 끝까지 다시 찾지 않게 한다. */
type Missing = Set<string>;

/** 여는 표시와 길이가 같은 닫는 백틱의 자리. */
function codeEnd(s: string, from: number, size: number, missing: Missing): number {
  const key = `\`${size}`;
  if (missing.has(key)) return -1;
  for (let i = s.indexOf("`", from); i >= 0; ) {
    const n = runLength(s, i);
    if (n === size) return i;
    i = s.indexOf("`", i + n);
  }
  missing.add(key);
  return -1;
}

/** 닫는 `*`/`_` 의 자리. 코드 안과 길이가 다른 표시는 건너뛴다. */
function emphasisEnd(s: string, from: number, mark: string, size: number, missing: Missing): number {
  const key = `${mark}${size}`;
  if (missing.has(key)) return -1;
  for (let i = from; i < s.length; ) {
    const c = s[i];
    if (c === "\\") {
      i += 2;
    } else if (c === "`") {
      const n = runLength(s, i);
      const end = codeEnd(s, i + n, n, missing);
      i = end < 0 ? i + n : end + n;
    } else if (c === mark) {
      const n = runLength(s, i);
      // `**a *b***` 의 끝 세 개는 안쪽 하나 + 바깥 둘
      const fits = n === size || (n === 3 && size < 3);
      const at = i + n - size;
      if (fits && i > from && !isSpace(s[i - 1]) && (size > 1 && mark === "*" ? true : !isWord(s[i + n]))) return at;
      i += n;
    } else {
      i += urlAt(s, i).length || 1;
    }
  }
  missing.add(key);
  return -1;
}

export function parseInline(s: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  const missing: Missing = new Set();
  let buf = "";
  const push = (node: Inline) => {
    if (buf) out.push(buf);
    buf = "";
    out.push(node);
  };
  for (let i = 0; i < s.length; ) {
    const c = s[i];
    if (c === "\\" && i + 1 < s.length && ESCAPABLE.test(s[i + 1])) {
      buf += s[i + 1];
      i += 2;
      continue;
    }
    // 주소 안의 _ 와 * 는 서식이 아니다 — 보이는 주소가 실제와 달라지면 안 된다.
    const url = urlAt(s, i);
    if (url) {
      buf += url;
      i += url.length;
      continue;
    }
    if (c === "`") {
      const n = runLength(s, i);
      const end = codeEnd(s, i + n, n, missing);
      if (end > 0) {
        const raw = s.slice(i + n, end);
        push({ type: "code", text: raw.trim() ? raw.replace(/^ (.*) $/s, "$1") : raw });
        i = end + n;
      } else {
        buf += s.slice(i, i + n);
        i += n;
      }
      continue;
    }
    if (c === "*" || c === "_") {
      const n = runLength(s, i);
      const opens = n <= 3 && !isSpace(s[i + n]) && (n > 1 && c === "*" ? !(isDigit(s[i - 1]) && isDigit(s[i + n])) : !isLetter(s[i - 1]));
      const end = opens && depth < MAX_DEPTH ? emphasisEnd(s, i + n, c, n, missing) : -1;
      if (end > 0) {
        const children = parseInline(s.slice(i + n, end), depth + 1);
        push(n === 3 ? { type: "strong", children: [{ type: "em", children }] } : { type: n === 2 ? "strong" : "em", children });
        i = end + n;
      } else {
        buf += s.slice(i, i + n);
        i += n;
      }
      continue;
    }
    buf += c;
    i += 1;
  }
  if (buf) out.push(buf);
  return out;
}

const FENCE = /^\s*(`{3,}|~{3,})([^`]*)$/;
/** 화면에서 빼도 되는 언어 이름. 그 밖의 글이 붙어 있으면 코드 첫 줄로 보인다. */
const LANG = /^[\w+#.-]{0,20}$/;
const HEADING = /^ {0,3}(#{1,6})[ \t]+(\S.*)$/;
const HR = /^ {0,3}(?:-(?:[ \t]*-){2,}|\*(?:[ \t]*\*){2,}|_(?:[ \t]*_){2,})[ \t]*$/;
const QUOTE = /^ {0,3}>[ \t]?/;
// 번호는 세 자리까지 — "2026. 12. 28" 은 목록이 아니라 날짜다.
const ITEM = /^([ \t]*)([-*+•]|(\d{1,3})[.)])[ \t]+(\S.*)$/;

const indentOf = (s: string) => /^[ \t]*/.exec(s)![0].replace(/\t/g, "    ").length;
const startsBlock = (l: string) => FENCE.test(l) || HEADING.test(l) || HR.test(l) || QUOTE.test(l) || ITEM.test(l);

/** 표 한 줄을 칸으로. `\|` 는 칸 나누기가 아니라 글자다. */
function cellsOf(line: string): string[] {
  const cells = [""];
  const s = line.trim();
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === "\\" && s[i + 1] === "|") {
      cells[cells.length - 1] += "|";
      i += 1;
    } else if (s[i] === "|") cells.push("");
    else cells[cells.length - 1] += s[i];
  }
  if (cells.length > 1 && !cells[0].trim()) cells.shift();
  if (cells.length > 1 && !cells[cells.length - 1].trim()) cells.pop();
  return cells.map((c) => c.trim());
}

/** 머리 줄 바로 아래가 칸 수가 같은 `|---|:--:|` 줄이면 정렬을, 아니면 null. */
function tableAlign(head: string, rule: string | undefined): Align[] | null {
  if (!head.includes("|") || !rule?.includes("|") || !/^[\s|:-]+$/.test(rule)) return null;
  const marks = cellsOf(rule);
  if (!marks.every((m) => /^:?-+:?$/.test(m)) || marks.length !== cellsOf(head).length) return null;
  return marks.map((m) => (m.endsWith(":") ? (m.startsWith(":") ? "center" : "right") : m.startsWith(":") ? "left" : null));
}

/** 제목 끝의 닫는 `#` 을 뗀다. 긴 공백에서 느려지지 않게 정규식 대신 뒤에서부터 센다. */
function headingText(raw: string): string {
  const s = raw.trimEnd();
  let n = s.length;
  while (n > 0 && s[n - 1] === "#") n -= 1;
  return n < s.length && n > 0 && isSpace(s[n - 1]) ? s.slice(0, n).trimEnd() : s;
}

function parseLines(lines: string[], depth: number): Block[] {
  const unclosed = new Set<string>();
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const [, fence, rest = ""] = FENCE.exec(line) ?? [];
    const info = rest.trim();
    let end = -1;
    if (fence && !unclosed.has(fence)) {
      for (let k = i + 1; k < lines.length && end < 0; k += 1) {
        const s = lines[k].trim();
        if (s.startsWith(fence) && runLength(s, 0) === s.length) end = k;
      }
      if (end < 0) unclosed.add(fence);
    }
    // 닫는 표시가 아직 안 왔으면(받는 중) 끝까지 코드로 본다. 문장이 붙어 있으면 닫힐 때까지 글로 둔다.
    if (fence && (end >= 0 || LANG.test(info))) {
      const pad = indentOf(line);
      const body = lines.slice(i + 1, end < 0 ? undefined : end).map((l) => l.slice(Math.min(pad, indentOf(l))));
      if (!LANG.test(info)) body.unshift(info);
      i = end < 0 ? lines.length : end + 1;
      out.push({ type: "code", text: body.join("\n") });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      out.push({ type: "heading", level: heading[1].length, text: parseInline(headingText(heading[2])) });
      i += 1;
      continue;
    }
    if (HR.test(line)) {
      out.push({ type: "hr" });
      i += 1;
      continue;
    }
    if (depth < MAX_DEPTH && QUOTE.test(line)) {
      const body: string[] = [];
      for (; i < lines.length && QUOTE.test(lines[i]); i += 1) body.push(lines[i].replace(QUOTE, ""));
      out.push({ type: "quote", children: parseLines(body, depth + 1) });
      continue;
    }
    const first = depth < MAX_DEPTH ? ITEM.exec(line) : null;
    if (first) {
      const base = indentOf(line);
      const ordered = first[3] !== undefined;
      const items: ListItem[] = [];
      const start = Number(first[3]);
      let count = start;
      let repeats = true;
      while (i < lines.length) {
        const m = ITEM.exec(lines[i]);
        if (!m || HR.test(lines[i]) || indentOf(lines[i]) > base + 1 || indentOf(lines[i]) < base || (m[3] !== undefined) !== ordered) break;
        i += 1;
        // 항목보다 들여 쓴 줄은 그 항목에 딸린다. 빈 줄은 뒤가 이어질 때만 넘어간다.
        const inner: string[] = [];
        while (i < lines.length) {
          let next = i;
          while (next < lines.length && !lines[next].trim()) next += 1;
          if (next >= lines.length || indentOf(lines[next]) < base + 2) break;
          for (; i <= next; i += 1) inner.push(lines[i]);
        }
        const same: string[] = [];
        while (inner.length && inner[0].trim() && !startsBlock(inner[0]) && !tableAlign(inner[0], inner[1])) same.push(inner.shift()!.trim());
        const item: ListItem = { text: parseInline([m[4], ...same].join("\n")), children: parseLines(inner, depth + 1) };
        // `1. 1. 1.` 은 차례로 세고, `10. 8. 5.` 는 쓴 번호를 지킨다.
        const n = Number(m[3]);
        repeats &&= n === start;
        if (ordered && n !== count && !repeats) {
          item.value = n;
          count = n;
        }
        count += 1;
        items.push(item);
        let next = i;
        while (next < lines.length && !lines[next].trim()) next += 1;
        if (next < lines.length && ITEM.test(lines[next])) i = next;
      }
      out.push({ type: "list", ordered, start: ordered ? start : 1, items });
      continue;
    }
    const align = tableAlign(line, lines[i + 1]);
    if (align) {
      const rows: Inline[][][] = [];
      for (i += 2; i < lines.length && lines[i].includes("|") && !startsBlock(lines[i]); i += 1) {
        const cells = cellsOf(lines[i]);
        // 머리보다 칸이 많으면 숨기지 않고 마지막 칸에 이어 붙인다.
        const last = cells.slice(align.length - 1).join(" | ");
        rows.push(align.map((_, k) => parseInline((k === align.length - 1 ? last : cells[k]) ?? "")));
      }
      out.push({ type: "table", align, head: cellsOf(line).map((c) => parseInline(c)), rows });
      continue;
    }
    // 줄바꿈은 쓴 대로 남긴다(pre-wrap).
    const para = [depth ? line.trimStart() : line];
    i += 1;
    while (i < lines.length && lines[i].trim() && (depth >= MAX_DEPTH || !startsBlock(lines[i])) && !tableAlign(lines[i], lines[i + 1])) {
      para.push(depth ? lines[i].trimStart() : lines[i]);
      i += 1;
    }
    out.push({ type: "p", text: parseInline(para.join("\n").trimEnd()) });
  }
  return out;
}

export const parseBasicMarkdown = (text: string): Block[] => parseLines(text.split(/\r?\n/), 0);
