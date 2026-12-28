import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { parseBasicMarkdown } from "../model/basicMarkdown";
import { BasicMarkdown } from "./BasicMarkdown";

const html = (text: string) => renderToStaticMarkup(<BasicMarkdown text={text} />).replace(/^<div[^>]*>|<\/div>$/g, "");

describe("BasicMarkdown 서식", () => {
  it("굵게·기울임·코드", () => {
    expect(html("**굵게** *기울임* `a*b*c`")).toBe("<p><strong>굵게</strong> <em>기울임</em> <code>a*b*c</code></p>");
    expect(html("***둘 다*** **a *b***")).toBe("<p><strong><em>둘 다</em></strong> <strong>a <em>b</em></strong></p>");
  });
  it("따옴표·괄호 뒤에 조사가 붙어도 굵게", () => {
    expect(html('**"캐시"**를 **TTL(만료)**로')).toBe("<p><strong>&quot;캐시&quot;</strong>를 <strong>TTL(만료)</strong>로</p>");
  });
  it("서식이 아닌 기호는 그대로", () => {
    for (const s of ["3 * 4 * 5", "2*3*4", "snake_case_name", "a ** b ** c", "**받는 중", "`열림", "#태그", "-5도", "a ****"])
      expect(html(s)).toBe(`<p>${s}</p>`);
    expect(html("\\*별\\*")).toBe("<p>*별*</p>");
  });
  it("제목 뒤의 글과 줄바꿈", () => {
    expect(html("## 배운 것 ##\n첫 줄\n둘째 줄\n\n다음")).toBe(
      '<p role="heading" aria-level="5" class="ai-md-h">배운 것</p><p>첫 줄\n둘째 줄</p><p>다음</p>',
    );
  });
  it("목록: 겹침, 이어진 번호, 빈 줄", () => {
    expect(html("할 일:\n- 가\n  - 나\n- 다\n\n끝")).toBe("<p>할 일:</p><ul><li>가<ul><li>나</li></ul></li><li>다</li></ul><p>끝</p>");
    expect(html("1. 가\n\n2. 나\n   - 다\n3. 라")).toBe('<ol start="1"><li>가</li><li>나<ul><li>다</li></ul></li><li>라</li></ol>');
    expect(html("1. 가\n- 나\n2. 다")).toBe('<ol start="1"><li>가</li></ol><ul><li>나</li></ul><ol start="2"><li>다</li></ol>');
    expect(html(" - 가\n- 나")).toContain("<li>나</li>");
  });
  it("이름·곱셈·거듭제곱의 기호는 서식이 아니다", () => {
    for (const s of ["회의_자료_최종.pdf", "가로*세로*높이", "2**10과 2**8"]) expect(html(s)).toBe(`<p>${s}</p>`);
    expect(html("캐시**만료**를")).toBe("<p>캐시<strong>만료</strong>를</p>");
  });
  it("목록 항목 바로 아래의 표", () => {
    expect(html("- 결과:\n  | a | b |\n  |---|---|\n  | 1 | 2 |")).toMatch(/^<ul><li>결과:<div class="ai-md-tb"><table>/);
  });
  it("코드 블록 표시 뒤에 설명이 붙어도 블록은 제자리에서 끝난다", () => {
    expect(html('```ts title="a.ts"\nx\n```\n다음')).toBe("<pre><code>ts title=&quot;a.ts&quot;\nx</code></pre><p>다음</p>");
    expect(html("```예시\nx\n```\n다음")).toBe("<pre><code>예시\nx</code></pre><p>다음</p>");
  });
  it("번호는 쓴 대로", () => {
    expect(html("1. A\n2. B\n\n1. C\n2. D")).toBe('<ol start="1"><li>A</li><li>B</li><li value="1">C</li><li>D</li></ol>');
    expect(html("10. 가\n8. 나\n9. 다")).toBe('<ol start="10"><li>가</li><li value="8">나</li><li>다</li></ol>');
    expect(html("1. 가\n1. 나")).toBe('<ol start="1"><li>가</li><li>나</li></ol>');
  });
  it("코드 블록 표시 뒤의 문장을 숨기지 않는다", () => {
    expect(html("```이 문장은 보여야 한다\nx")).toContain("이 문장은 보여야 한다");
  });
  it("아무렇게나 섞어도 글자가 빠지거나 순서가 바뀌지 않는다", () => {
    const bits = ["**", "*", "_", "__", "`", "```", "~~~", "# ", "## ", "- ", "1. ", "> ", "|", "|---|---|", "---", "\\", "\n", "\n\n", "  ", "    ", " ", "[", "](", ")", "<", ">", "https://"];
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let k = 0; k < 4000; k += 1) {
      let src = "";
      let want = "";
      for (let j = 0; j < 14; j += 1) {
        src += bits[rnd(bits.length)];
        if (rnd(2)) {
          const c = String.fromCharCode(0xac00 + j);
          src += c;
          want += c;
        }
      }
      const text = html(src).replace(/<[^>]*>/g, "");
      expect(text.replace(/[^\uac00-\ud7a3]/g, ""), JSON.stringify(src)).toBe(want);
    }
  });
  it("날짜는 번호 목록이 아니다", () => {
    expect(html("2026. 12. 28 회의")).toBe("<p>2026. 12. 28 회의</p>");
  });
  it("인용·구분선·코드 블록(닫히기 전에도)", () => {
    expect(html("> 가\n> **나**\n\n---\n```ts\nconst a = '**';\n```")).toBe(
      "<blockquote><p>가\n<strong>나</strong></p></blockquote><hr/><pre><code>const a = &#x27;**&#x27;;</code></pre>",
    );
    expect(html("```\n## 코드")).toBe("<pre><code>## 코드</code></pre>");
  });
});

describe("BasicMarkdown 표", () => {
  it("정렬, 칸 안의 서식, 앞뒤 글", () => {
    expect(html("결과:\n| 항목 | 값 |\n|:--|--:|\n| **캐시** | `a\\|b` |\n끝")).toBe(
      '<p>결과:</p><div class="ai-md-tb"><table><thead><tr><th scope="col" data-align="left">항목</th><th scope="col" data-align="right">값</th></tr></thead>' +
        '<tbody><tr><td data-align="left"><strong>캐시</strong></td><td data-align="right"><code>a|b</code></td></tr></tbody></table></div><p>끝</p>',
    );
  });
  it("바깥 세로줄이 없어도, 칸 수가 달라도 글을 숨기지 않는다", () => {
    const h = html("a | b\n--- | ---\n1\\|2 | 3 | 4\n5 |\n");
    expect(h).toContain("<tr><td>1|2</td><td>3 | 4</td></tr><tr><td>5</td><td></td></tr>");
  });
  it("표가 아닌 세로줄은 그대로", () => {
    for (const s of ["a | b", "| a | b |\n| c | d |", "| a | b |\n|---|", "a || b"]) expect(html(s)).toBe(`<p>${s}</p>`);
  });
});

describe("BasicMarkdown 보안: 링크·이미지·HTML 은 글자로만", () => {
  const evil = [
    "![x](https://evil.test/a.png)",
    "**![x](https://evil.test/a.png)**",
    "- ![x][r]\n\n[r]: https://evil.test/a.png",
    "[눌러](https://evil.test)",
    "[눌러](javascript:alert(1))",
    "<https://evil.test>",
    "https://evil.test",
    "<img src=x onerror=alert(1)>",
    "> <a href='https://evil.test'>x</a>",
    "`<script>alert(1)</script>`",
    "```\n<iframe src=https://evil.test>\n```",
    "| ![x](https://evil.test/a.png) | [눌러](https://evil.test) |\n|---|---|\n| <img src=x onerror=alert(1)> | https://evil.test |",
    '## <svg onload="alert(1)">',
  ];
  it.each(evil)("%s", (s) => {
    const tags = [...html(s).matchAll(/<([a-z]+)([^>]*)>/g)];
    for (const [, tag, attrs] of tags) {
      expect(["p", "ul", "ol", "li", "strong", "em", "code", "pre", "blockquote", "hr", "div", "table", "thead", "tbody", "tr", "th", "td"]).toContain(tag);
      expect(attrs).not.toMatch(/href|src|style|on\w+=/);
    }
  });
  it("주소는 쓴 글자 그대로 보인다", () => {
    expect(html("https://a.test/*x*/c")).toBe("<p>https://a.test/*x*/c</p>");
    expect(html("*참고 https://a.test/*/b 문서*")).toBe("<p><em>참고 https://a.test/*/b 문서</em></p>");
    expect(html("**https://a.test/x**를")).toBe("<p><strong>https://a.test/x</strong>를</p>");
    expect(html("(https://a.test)**굵게**")).toBe("<p>(https://a.test)<strong>굵게</strong></p>");
    expect(html("https://a.test/_x_/*y*")).toContain("https://a.test/_x_/");
    expect(html("**https://a.test/x**")).toBe("<p><strong>https://a.test/x</strong></p>");
  });
  it("일부러 꼬아 놓은 긴 글도 금방 끝난다", () => {
    const t = performance.now();
    for (const s of ["**a ", "*a ", "`a ``", "> ", "- ", "_*", "**_", "h", "  - a\n", "\n", "|", "|-", "a|b\n", "a|b\n-|-\n", "```x y\n", "https://a*"]) {
      const one = performance.now();
      parseBasicMarkdown(s.repeat(5000));
      expect(performance.now() - one, JSON.stringify(s)).toBeLessThan(1000);
    }
    parseBasicMarkdown(`## a${" ".repeat(20000)}b`);
    parseBasicMarkdown(`${"## a" + " #".repeat(10000)}b`);
    parseBasicMarkdown(Array.from({ length: 2000 }, (_, i) => `${" ".repeat(i * 2)}- a`).join("\n"));
    expect(performance.now() - t).toBeLessThan(3000);
  });
});
