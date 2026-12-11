/**
 * text/event-stream 파서(순수 함수, DOM·fetch 의존 없음).
 *  - 줄 끝 \r\n · \r · \n 을 모두 받는다(sse-starlette 는 \r\n 을 쓴다).
 *    청크가 \r 로 끝나면 다음 청크의 \n 과 짝일 수 있으므로 한 글자 이월한다.
 *  - 빈 줄에서 이벤트를 끝내고, 여러 data: 줄은 \n 으로 잇는다(SSE 규격).
 *  - end() 는 스트림이 끝날 때 남은 버퍼(빈 줄 없이 끝난 마지막 이벤트)를 처리한다.
 */
export interface SSEParser {
  push(text: string): void;
  end(): void;
}

export function createSSEParser(onData: (data: string) => void): SSEParser {
  let pending = ""; // 아직 줄이 끝나지 않은 문자열
  let dataLines: string[] = [];

  const dispatch = () => {
    if (dataLines.length > 0) onData(dataLines.join("\n"));
    dataLines = [];
  };

  const handleLine = (line: string) => {
    if (line === "") {
      dispatch();
      return;
    }
    if (line.startsWith(":")) return; // 주석(keep-alive)
    const idx = line.indexOf(":");
    const field = idx === -1 ? line : line.slice(0, idx);
    let value = idx === -1 ? "" : line.slice(idx + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "data") dataLines.push(value);
  };

  const drain = (final: boolean) => {
    let text = pending;
    // 청크 끝의 \r 은 \r\n 의 앞쪽일 수 있다 — 마지막이 아니면 이월.
    let carry = "";
    if (!final && text.endsWith("\r")) {
      carry = "\r";
      text = text.slice(0, -1);
    }
    const normalized = text.replace(/\r\n?/g, "\n");
    const parts = normalized.split("\n");
    pending = (final ? "" : parts.pop() ?? "") + carry;
    if (final) {
      const last = parts.pop();
      for (const line of parts) handleLine(line);
      if (last !== undefined && last !== "") handleLine(last);
      dispatch();
      return;
    }
    for (const line of parts) handleLine(line);
  };

  return {
    push(text: string) {
      pending += text;
      drain(false);
    },
    end() {
      drain(true);
    },
  };
}
