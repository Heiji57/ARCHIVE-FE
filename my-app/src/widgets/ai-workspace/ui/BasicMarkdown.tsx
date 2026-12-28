import { Fragment, useMemo, type ReactNode } from "react";
import { parseBasicMarkdown, type Block, type Inline } from "../model/basicMarkdown";
import "./basic-markdown.css";

const inline = (nodes: Inline[]): ReactNode =>
  nodes.map((n, i) => {
    if (typeof n === "string") return <Fragment key={i}>{n}</Fragment>;
    if (n.type === "code") return <code key={i}>{n.text}</code>;
    return n.type === "strong" ? <strong key={i}>{inline(n.children)}</strong> : <em key={i}>{inline(n.children)}</em>;
  });

const blocks = (list: Block[]): ReactNode =>
  list.map((b, i) => {
    switch (b.type) {
      case "heading":
        // 화면의 제목 단계(h1~h3)와 섞이지 않게 카드 제목 아래 단계로만 둔다.
        return (
          <p key={i} role="heading" aria-level={Math.min(6, b.level + 3)} className="ai-md-h">
            {inline(b.text)}
          </p>
        );
      case "quote":
        return <blockquote key={i}>{blocks(b.children)}</blockquote>;
      case "code":
        return (
          <pre key={i}>
            <code>{b.text}</code>
          </pre>
        );
      case "table":
        // 좁은 화면에서는 표만 가로로 밀어 본다.
        return (
          <div key={i} className="ai-md-tb">
            <table>
              <thead>
                <tr>
                  {b.head.map((c, k) => (
                    <th key={k} scope="col" data-align={b.align[k] ?? undefined}>
                      {inline(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((r, n) => (
                  <tr key={n}>
                    {r.map((c, k) => (
                      <td key={k} data-align={b.align[k] ?? undefined}>
                        {inline(c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case "hr":
        return <hr key={i} />;
      case "list": {
        const items = b.items.map((it, k) => (
          <li key={k} value={it.value}>
            {inline(it.text)}
            {blocks(it.children)}
          </li>
        ));
        return b.ordered ? (
          <ol key={i} start={b.start}>
            {items}
          </ol>
        ) : (
          <ul key={i}>{items}</ul>
        );
      }
      default:
        return <p key={i}>{inline(b.text)}</p>;
    }
  });

/**
 * AI 가 쓴 긴 글(답, 제안 요약, 회고 본문)을 기본 서식만 살려 보여 준다.
 *  - React 요소와 텍스트 노드로만 그린다 — dangerouslySetInnerHTML 을 쓰지 않는다.
 *  - 링크·이미지·HTML 은 PlainText 처럼 글자로만 보인다. 여기에 a·img 를 더하지 않는다(프롬프트 주입 방어).
 *  - 제목·이름·질문처럼 짧은 글과 전후 비교는 계속 PlainText 로 그린다.
 */
export function BasicMarkdown({ text, className }: { text: string; className?: string }) {
  const parsed = useMemo(() => parseBasicMarkdown(text), [text]);
  return <div className={`ai-plain ai-md ${className ?? ""}`}>{blocks(parsed)}</div>;
}
