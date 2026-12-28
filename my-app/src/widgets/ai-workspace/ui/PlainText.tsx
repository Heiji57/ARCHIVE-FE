/**
 * AI 가 쓴 짧은 글(제목·이름·질문)과 전후 비교를 일반 텍스트로만 보여 준다(지시서 7.1).
 * 답·요약·회고 본문은 기본 서식만 살리는 BasicMarkdown 으로 그린다.
 *  - React 텍스트 노드로만 넣는다 — dangerouslySetInnerHTML·마크다운 렌더러·linkify 를 쓰지 않는다.
 *  - 따라서 `![x](https://…)` 나 `<img src=…>` 가 섞여도 글자로만 보이고 원격 요청이 생기지 않는다.
 *  - `[링크 숨김]` 은 서버가 지운 자리 — 그대로 보여 준다.
 */
export function PlainText({ text, className, inline = false }: { text: string; className?: string; inline?: boolean }) {
  const cls = `ai-plain ${className ?? ""}`;
  return inline ? <span className={cls}>{text}</span> : <div className={cls}>{text}</div>;
}

/** 메시지 toolCalls(모양 미정)를 JSON 일반 텍스트로 접어서 보여 준다. */
export function ToolCallsText({ toolCalls, label }: { toolCalls: unknown[]; label: string }) {
  if (toolCalls.length === 0) return null;
  let text: string;
  try {
    text = JSON.stringify(toolCalls, null, 2);
  } catch {
    text = String(toolCalls);
  }
  return (
    <details className="ai-toolcalls">
      <summary>{label}</summary>
      <pre className="ai-plain">{text}</pre>
    </details>
  );
}
