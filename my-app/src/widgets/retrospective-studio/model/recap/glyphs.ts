/** 리캡 글자 배치 계산(시안 단위: 본문 폭 520). */
const ROW = 520;
const SPACE = 8;

/** 한 줄 안에서 글자마다 차지할 폭. sel 이 이 줄에 없으면 모두 나눠 갖는다. */
export function glyphWidths(counts: number[], sel: number, big: number, max: number, base = 0.45): number[] {
  const on = sel >= 0 && sel < counts.length;
  const weight = (c: number) => (max ? c + max * base : 1);
  const sum = counts.reduce((a, c, i) => a + (i === sel ? 0 : weight(c)), 0);
  const room = ROW - SPACE * (counts.length - 1) - (on ? big : 0);
  return counts.map((c, i) => (i === sel ? big : (room * weight(c)) / sum));
}

/** "**일**과 …" 를 낱말마다 [글, 강조] 조각으로. 강조와 조사가 붙은 낱말은 한 덩어리로 남는다. */
export function sentenceWords(sentence: string): Array<Array<{ text: string; em: boolean }>> {
  const words: Array<Array<{ text: string; em: boolean }>> = [[]];
  sentence.split("**").forEach((part, k) => {
    part.split(/\s+/).forEach((w, i) => {
      if (i > 0) words.push([]);
      if (w) words[words.length - 1].push({ text: w, em: k % 2 === 1 });
    });
  });
  return words.filter((w) => w.length);
}
