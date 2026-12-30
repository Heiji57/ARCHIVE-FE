import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { parseRecap } from "@/entities/entry/lib/recapMarkdown";
import type { JournalEntry } from "@/entities/entry/model/types";
import { RETRO_SEED_ENTRIES } from "@/app/config/seed/retroSeed";
import { RECAP_SEED_TODOS } from "@/app/config/seed/recapSeed";
import { translate, type TranslateFn } from "@/shared/lib/i18n";
import { I18nContext } from "@/shared/lib/i18n/context";
import { glyphWidths, sentenceWords } from "../../model/recap/glyphs";
import { unitLabel } from "../../model/recap/labels";
import { buildRecapStats, sceneIds } from "../../model/recap/recapStats";
import { DoneScene, FinalScene, SectionScene, SentenceScene, WrittenScene } from "./scenes";

const t: TranslateFn = (k, v) => translate("ko", k, v);
const html = (node: ReactNode) => renderToStaticMarkup(<I18nContext.Provider value={{ locale: "ko", t }}>{node}</I18nContext.Provider>);
const noop = () => {};

const week = RETRO_SEED_ENTRIES.find((e) => e.id === "w1025") as JournalEntry;
const doc = parseRecap(week.content);
const stats = buildRecapStats({ kind: "weekly", start: "2026-10-26", end: "2026-11-01", today: "2026-11-03", weekStart: "mon", todos: RECAP_SEED_TODOS, entries: RETRO_SEED_ENTRIES });
const labels = stats.units.map((_, i) => unitLabel(t, "ko", "weekly", stats.units, i));
const all = [
  html(<DoneScene kind="weekly" total={stats.total} />),
  html(<WrittenScene kind="weekly" stats={stats} labels={labels} />),
  html(<SentenceScene kind="weekly" doc={doc} stats={stats} labels={labels} onOpen={noop} />),
  ...doc.sections.map((s) => html(<SectionScene section={s} find={() => null} onOpen={noop} />)),
  html(<FinalScene name="10월 4주차 회고" title={doc.title ?? ""} stats={stats} onAll={noop} onClose={noop} />),
];

describe("리캡 장면", () => {
  it("데모 주간: 숫자, 쓴 날, 한 일, 섹션, 마무리가 이어진다", () => {
    expect(sceneIds(doc, stats)).toEqual(["title", "done", "busy", "written", "sentence", "sec-0", "sec-1", "sec-2", "final"]);
    expect(all[0]).toContain("11 한 주 동안");
    expect(all[1]).toContain("7일 중 4일,");
    expect(all[2]).toContain("<em>연결</em>과");
    expect(all[2]).toContain("스크롤 보정 공용으로 빼기, 디자인 리뷰");
    expect(all[3]).toContain("잘된 점");
    expect(all[6]).toContain("알림과 월간 뷰를 끝까지 마무리한 한 주");
    expect(all[6]).toContain("확인했습니다");
  });

  it("고칠 수 있는 곳이 없고 괄호 날짜가 보이지 않는다", () => {
    const text = all.join("");
    expect(text).not.toMatch(/contenteditable|<input|<textarea/i);
    expect(text).not.toMatch(/\(2026-/);
  });

  it("갈 회고가 있는 날짜만 연결이 된다", () => {
    const s = doc.sections[0];
    expect(html(<SectionScene section={s} find={() => null} onOpen={noop} />)).not.toContain("회고 읽기");
    expect(html(<SectionScene section={s} find={(r) => (r === "2026-10-30" ? week : null)} onOpen={noop} />)).toContain("10/30 회고 읽기");
  });

  it("숫자를 못 읽었거나 끝낸 일이 없으면 그래프와 0 을 보여 주지 않는다", () => {
    const none = buildRecapStats({ kind: "weekly", start: "2026-10-26", end: "2026-11-01", today: "2026-11-03", weekStart: "mon", todos: [], entries: RETRO_SEED_ENTRIES });
    expect(sceneIds(doc, none).slice(0, 3)).toEqual(["title", "written", "sentence"]);
    const a = html(<FinalScene name="n" title="t" stats={none} onAll={noop} onClose={noop} />);
    expect(a).not.toContain('class="mb"');
    expect(a).not.toContain("끝낸 일");
    expect(a).toContain("4편");
    expect(html(<FinalScene name="n" title="t" stats={null} onAll={noop} onClose={noop} />)).not.toContain("<dl");
  });
});

describe("글자 배치", () => {
  it("한 줄의 폭을 넘지 않고 고른 글자는 정한 폭, 많이 끝낸 날이 더 크다", () => {
    const w = glyphWidths([1, 2, 2, 0, 4, 1, 1], 4, 315, 4);
    expect(w[4]).toBe(315);
    expect(w.reduce((a, b) => a + b, 0) + 8 * 6).toBeCloseTo(520);
    expect(w[1]).toBeGreaterThan(w[0]);
    expect(w[3]).toBeGreaterThan(0);
  });

  it("너무 좁아지는 글자는 가장 작은 폭을 지키고 한 줄의 폭은 그대로다", () => {
    const w = glyphWidths([0, 5, 5, 0, 5, 0, 5], 4, 315, 5, 0.45, Array(7).fill(19));
    expect(Math.min(...w)).toBe(19);
    expect(w[4]).toBe(315);
    expect(w.reduce((a, b) => a + b, 0) + 8 * 6).toBeCloseTo(520);
  });

  it("고르기 전에는 모두 같은 폭이다", () => {
    expect(new Set(glyphWidths([0, 0, 0], -1, 315, 0)).size).toBe(1);
  });

  it("강조와 붙은 조사는 한 낱말로 남는다", () => {
    expect(sentenceWords("**API 연결**과 끝")).toEqual([[{ text: "API", em: true }], [{ text: "연결", em: true }, { text: "과", em: false }], [{ text: "끝", em: false }]]);
  });
});
