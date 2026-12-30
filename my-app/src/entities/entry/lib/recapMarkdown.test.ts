import { describe, expect, it } from "vitest";
import { emptySummaryText, isEmptySummary, parseRecap, recapCardText, recapTitle, stripRefs } from "./recapMarkdown";

const NEW = `# 알림과 월간 뷰를 끝까지 마무리한 한 주
**알림 설정 API 연결**(2026-10-28)과 **월간 뷰 무한 스크롤** (2026-10-30)이 중심이었던 한 주.

## 잘된 점
- 스크롤 보정을 \`공용\`으로 뽑음 (2026-10-30)
  - 월간 뷰도 같은 코드를 씁니다.
  - 두 화면이 같이 고쳐졌습니다. (2026-10-28)
- 로케일 16개를 마침

## 다음 주에
- [ ] 테스트 먼저 쓰기
`;

describe("parseRecap", () => {
  it("새 모양: 기간 제목, 한 문장, 섹션", () => {
    const d = parseRecap(NEW);
    expect(d.title).toBe("알림과 월간 뷰를 끝까지 마무리한 한 주");
    expect(d.sentence).toBe("**알림 설정 API 연결**과 **월간 뷰 무한 스크롤**이 중심이었던 한 주.");
    expect(d.sections.map((s) => s.title)).toEqual(["잘된 점", "다음 주에"]);
    expect(d.sections[0].items).toEqual([
      { text: "스크롤 보정을 공용으로 뽑음", checkbox: false, note: "월간 뷰도 같은 코드를 씁니다. 두 화면이 같이 고쳐졌습니다.", refs: ["2026-10-30", "2026-10-28"] },
      { text: "로케일 16개를 마침", checkbox: false, note: "", refs: [] },
    ]);
    expect(d.sections[1].items?.[0].checkbox).toBe(true);
  });

  it("다음 문단에 굵은 글씨가 없으면 예전 요약이고 그 제목은 섹션이 된다", () => {
    const d = parseRecap("# 주간 회고\n그냥 문장\n\n## 한 일\n- 하나");
    expect(d.title).toBeNull();
    expect(d.sentence).toBeNull();
    expect(d.sections.map((s) => s.title)).toEqual(["주간 회고", "한 일"]);
    expect(d.sections[0].items).toBeNull();
  });

  it("예전 요약의 연도 없는 날짜는 건드리지 않는다", () => {
    const d = parseRecap("## 한 주 요약\n문단 (10/30)\n\n## 잘된 점\n- 공용으로 뽑음 (10/30)");
    expect(d.sections[0].markdown).toBe("문단 (10/30)");
    expect(d.sections[1].items?.[0]).toMatchObject({ text: "공용으로 뽑음 (10/30)", refs: [] });
  });

  it("제목이 하나도 없으면 본문 전체가 한 섹션", () => {
    const d = parseRecap("첫 문단\n\n둘째 문단");
    expect(d.sections).toEqual([{ title: "", items: null, markdown: "첫 문단\n\n둘째 문단" }]);
  });

  it("작은 제목은 앞 섹션에 남고, 코드 블록 안의 # 은 제목이 아니다", () => {
    const d = parseRecap("## 한 일\n### 작은 제목\n- 하나\n```\n# 주석\n```\n## 다음");
    expect(d.sections.map((s) => s.title)).toEqual(["한 일"]);
    expect(d.sections[0].items).toBeNull();
    expect(d.sections[0].markdown).toContain("# 주석");
  });

  it("번호 목록과 표가 섞이면 마크다운으로 둔다", () => {
    expect(parseRecap("## a\n1. 하나\n2. 둘").sections[0].items).toBeNull();
    expect(parseRecap("## a\n- 하나\n\n| a | b |\n|---|---|\n| 1 | 2 |").sections[0].items).toBeNull();
  });

  it("없음뿐이거나 비어 있는 섹션은 뺀다", () => {
    expect(parseRecap("## a\n- (없음)\n\n## b\n- (none)\n\n## c\n없음\n\n## d\n- x").sections.map((s) => s.title)).toEqual(["d"]);
  });

  it("한 문장과 첫 제목 사이의 글은 제목 없는 섹션이 된다", () => {
    const d = parseRecap("# 제목\n**굵게** 문장.\n\n더 쓴 문단\n\n## a\n- x");
    expect(d.sections.map((s) => [s.title, s.markdown])).toEqual([["", "더 쓴 문단"], ["a", "- x"]]);
  });
});

describe("그 밖에", () => {
  it("stripRefs 는 연도가 있는 날짜 괄호만 지운다", () => {
    expect(stripRefs("가 (2026-10-28, 2026-10-30) 나(2026-10) 다 (10/30) 라 (2026)")).toBe("가 나 다 (10/30) 라 (2026)");
  });
  it("recapTitle", () => {
    expect(recapTitle(NEW)).toBe("알림과 월간 뷰를 끝까지 마무리한 한 주");
    expect(recapTitle("## a\n- b")).toBeNull();
    expect(recapTitle("")).toBeNull();
  });
  it("recapCardText 는 제목 줄과 날짜를 뺀다", () => {
    const x = recapCardText(NEW);
    expect(x).not.toContain("# 알림과");
    expect(x).not.toContain("2026-10");
    expect(x).toContain("중심이었던 한 주.");
  });
  it("isEmptySummary", () => {
    expect(isEmptySummary("이 기간에 기록된 회고가 없습니다.")).toBe(true);
    expect(isEmptySummary("  \n")).toBe(true);
    expect(["ko", "en", "ja", "zh-TW", "fr"].map((l) => isEmptySummary(emptySummaryText(l)))).toEqual([true, true, true, true, true]);
    expect(isEmptySummary("이번 주는 푹 쉬었다.")).toBe(false); // 전에 한 줄로 고친 요약
    expect(isEmptySummary("- 하나")).toBe(false);
    expect(isEmptySummary("**한 일** 이 많았다")).toBe(false);
    expect(isEmptySummary("한 줄\n두 줄")).toBe(false);
    expect(isEmptySummary("## 제목")).toBe(false);
  });
});
