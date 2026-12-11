// SSE 파서 확인: node --experimental-strip-types scripts/sse-parser.check.ts (pnpm check:sse)
import { createSSEParser } from "../src/shared/api/sseParser.ts";
import assert from "node:assert/strict";
function run(chunks: string[]): string[] { const out: string[] = []; const p = createSSEParser((d) => out.push(d)); for (const c of chunks) p.push(c); p.end(); return out; }
const crlf = 'data: {"type":"step","text":"a"}\r\n\r\ndata: {"type":"done","messageId":"m"}\r\n\r\n';
assert.deepEqual(run([crlf]), ['{"type":"step","text":"a"}', '{"type":"done","messageId":"m"}']);
// split every char, including between \r and \n
assert.deepEqual(run(crlf.split("")), ['{"type":"step","text":"a"}', '{"type":"done","messageId":"m"}']);
// split exactly after \r
const i = crlf.indexOf("\r\n\r\n") + 1;
assert.deepEqual(run([crlf.slice(0, i), crlf.slice(i)]).length, 2);
// LF only
assert.deepEqual(run(['data: 1\n\ndata: 2\n\n']), ['1', '2']);
// last event without trailing blank line
assert.deepEqual(run(['data: 1\r\n\r\ndata: 2']), ['1', '2']);
// comments, event lines, multi data
assert.deepEqual(run([': ping\r\n\r\nevent: x\r\ndata: a\r\ndata: b\r\n\r\n']), ['a\nb']);
console.log("SSE parser OK");
