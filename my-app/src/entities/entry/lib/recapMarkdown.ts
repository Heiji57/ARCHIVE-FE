/**
 * 주간·월간·연간 요약 마크다운 읽기.
 * 약속한 모양(docs/superpowers/specs/2026-12-29-retro-recap-design.md 1번):
 *   # 무엇을 한 어떤 기간인지
 *   **중요한 일**(2026-10-28)이 든 한 문장
 *   ## 섹션 …
 * 이 모양이 아니면 예전 요약으로 보고 title, sentence 를 null 로 둔다.
 */
export interface RecapItem {
  text: string;
  checkbox: boolean;
  /** 들여 쓴 줄을 이은 설명. 없으면 "". */
  note: string;
  /** 근거가 된 날 "2026-10-28" 또는 달 "2026-10". */
  refs: string[];
}

export interface RecapSection {
  title: string;
  /** 단순한 목록이면 항목들, 문단·표·번호 목록이 섞였으면 null(markdown 을 그대로 그린다). */
  items: RecapItem[] | null;
  markdown: string;
}

export interface RecapDoc {
  title: string | null;
  sentence: string | null;
  sections: RecapSection[];
}

const DATE = String.raw`\d{4}-\d{2}(?:-\d{2})?`;
const REFS = new RegExp(String.raw`\s*\((${DATE}(?:\s*[,~·]\s*${DATE})*)\)`, "g");
const NONE = /^(?:[-*+]\s+)?\(?(?:없음|none|n\/a)\)?\.?$/i;

/** 연도가 있는 날짜 괄호를 지운다. "(10/30)" 처럼 약속에 없는 것은 그대로 둔다. */
export const stripRefs = (text: string): string => text.replace(REFS, "");

const refsOf = (text: string): string[] => [...text.matchAll(REFS)].flatMap((m) => m[1].match(new RegExp(DATE, "g")) ?? []);

/** 한 줄 글에서 서식 기호를 뺀다. */
const plain = (s: string): string =>
  stripRefs(s)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|~~|`/g, "")
    .replace(/(^|[^*])\*(?!\s)([^*]+)\*/g, "$1$2")
    .trim();

/** 제목과 들여쓰기 목록만 있는 내용을 항목으로. 다른 것이 섞였으면 null. */
function readItems(lines: string[]): RecapItem[] | null {
  const out: RecapItem[] = [];
  for (const l of lines) {
    if (!l.trim()) continue;
    const top = /^[-*+]\s+(?:\[([ xX])\]\s+)?(.+)$/.exec(l);
    if (top) {
      out.push({ text: plain(top[2]), checkbox: top[1] !== undefined, note: "", refs: refsOf(top[2]) });
      continue;
    }
    const cur = out[out.length - 1];
    if (!cur || !/^\s+\S/.test(l)) return null;
    const text = l.trim().replace(/^[-*+]\s+(?:\[[ xX]\]\s+)?/, "");
    if (/^(\d+\.\s|\||>|```)/.test(text)) return null;
    cur.note = [cur.note, plain(text)].filter(Boolean).join(" ");
    cur.refs = [...new Set([...cur.refs, ...refsOf(text)])];
  }
  return out.length ? out : null;
}

/** 새 모양의 머리(제목 줄과 한 문장). 본문이 시작하는 줄 번호를 같이 준다. */
function readHead(lines: string[]): { title: string; sentence: string; next: number } | null {
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i += 1;
  const h = /^#\s+(.+)$/.exec(lines[i] ?? "");
  if (!h) return null;
  i += 1;
  while (i < lines.length && !lines[i].trim()) i += 1;
  const para: string[] = [];
  while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|[-*+]\s|\d+\.\s|>|\||```)/.test(lines[i])) {
    para.push(lines[i].trim());
    i += 1;
  }
  const sentence = stripRefs(para.join(" "));
  if (!/\*\*[^*]+\*\*/.test(sentence)) return null;
  return { title: plain(h[1]), sentence, next: i };
}

export function parseRecap(md: string): RecapDoc {
  const lines = md.split(/\r?\n/);
  const head = readHead(lines);
  const raw: Array<{ title: string; lines: string[] }> = [{ title: "", lines: [] }];
  let fence = false;
  for (const l of lines.slice(head?.next ?? 0)) {
    if (/^\s*```/.test(l)) fence = !fence;
    const h = fence ? null : /^#{1,2}\s+(.+?)\s*#*$/.exec(l);
    if (h) raw.push({ title: plain(h[1]), lines: [] });
    else raw[raw.length - 1].lines.push(l);
  }
  const sections = raw.flatMap(({ title, lines: body }): RecapSection[] => {
    const kept = body.filter((l) => l.trim());
    if (!kept.length || (kept.length === 1 && NONE.test(kept[0].trim()))) return [];
    return [{ title, items: readItems(body), markdown: stripRefs(body.join("\n").trim()) }];
  });
  return { title: head?.title ?? null, sentence: head?.sentence ?? null, sections };
}

/** 무엇을 한 어떤 기간인지. 예전 요약이면 null. */
export const recapTitle = (md: string): string | null => readHead(md.split(/\r?\n/))?.title ?? null;

/** 카드에 보일 글: 카드 제목으로 쓰는 첫 줄과 날짜 괄호를 뺀다. */
export function recapCardText(md: string): string {
  return stripRefs(recapTitle(md) === null ? md : md.replace(/^\s*#\s+.*$/m, "").trimStart());
}

/** 기록이 없는 기간의 안내 문구. 서버 summary_empty_defaults.py 와 같다(없는 언어는 en). */
const EMPTY_TEXT: Record<string, string> = {
  ko: "이 기간에 기록된 회고가 없습니다.",
  en: "No retrospectives were recorded in this period.",
  ja: "この期間に記録された振り返りはありません。",
  zh: "此期间没有记录的回顾。",
};
const EMPTY_TEXTS = new Set(Object.values(EMPTY_TEXT));

export const emptySummaryText = (locale: string): string => EMPTY_TEXT[locale.split("-")[0]] ?? EMPTY_TEXT.en;

/** 기록이 없는 기간인지. 전에 한 줄로 고쳐 둔 요약은 내용이 있는 글이므로 문구가 같을 때만이다. */
export function isEmptySummary(md: string): boolean {
  const text = md.trim();
  return !text || EMPTY_TEXTS.has(text);
}
