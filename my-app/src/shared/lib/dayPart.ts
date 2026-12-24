/** 하루의 때. 사용자 시간대의 시각으로 정한다. */
export type DayPart = "dawn" | "day" | "dusk" | "night";

/** 아침 5~10시, 낮 10~17시, 저녁 17~20시, 그 밖은 밤. */
export function dayPartOf(minutes: number): DayPart {
  const h = minutes / 60;
  if (h < 5 || h >= 20) return "night";
  if (h < 10) return "dawn";
  return h < 17 ? "day" : "dusk";
}

/** 그 시간대의 지금 시각(자정 기준 분). 시간대를 모르거나 잘못됐으면 이 기기 시각. */
export function minutesInTz(now: Date, timeZone?: string | null): number {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
      const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
      const m = get("hour") * 60 + get("minute");
      if (Number.isFinite(m)) return m;
    } catch {
      /* 모르는 시간대 */
    }
  }
  return now.getHours() * 60 + now.getMinutes();
}

/** 때마다 빛의 자리(가로 0~1)와 색: 번지는 빛, 먼 하늘, 지평선. */
const SKY: Record<DayPart, [number, string, string, string]> = {
  dawn: [0.26, "#d79a86", "#7d6fb8", "#ffe9dd"],
  day: [0.5, "#86a6e6", "#4c62ac", "#f1f6ff"],
  dusk: [0.74, "#b57cc0", "#5a51a8", "#ffe4f2"],
  night: [0.5, "#5e6ad2", "#2f3680", "#c9ceff"],
};

export const SCENE_H = 74;
const n1 = (v: number) => Math.round(v * 10) / 10;

/** 머리줄 뒤 "얇은 풍경": 둥근 지평선과 그 위로 번지는 빛(SVG). 선 아래는 칠하지 않아 원래 바탕이 보인다. */
export function sceneSvg(w: number, part: DayPart): string {
  const [x, a, b, c] = SKY[part];
  const top = 64;
  const R = (w * w) / 72;
  const lx = w * x;
  const y = (q: number) => top + R - Math.sqrt(R * R - (q - w / 2) ** 2);
  const line = `M0 ${n1(y(0))}A${n1(R)} ${n1(R)} 0 0 1 ${w} ${n1(y(w))}`;
  const glow = (id: string, rx: number, ry: number, stops: Array<[number, string, number]>) =>
    `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${n1(lx)} ${n1(y(lx))}) scale(${n1(rx)} ${n1(ry)})">` +
    stops.map(([o, col, op]) => `<stop offset="${o}" stop-color="${col}" stop-opacity="${op}"/>`).join("") +
    "</radialGradient>";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${SCENE_H}" viewBox="0 0 ${w} ${SCENE_H}"><defs>` +
    glow("a", w * 0.62, 62, [[0, a, 0.5], [0.36, b, 0.28], [1, b, 0]]) +
    glow("l", w * 0.6, w * 0.6, [[0, c, 1], [0.26, a, 0.8], [1, b, 0]]) +
    `</defs><path d="${line}V0H0Z" fill="url(#a)"/><path d="${line}" fill="none" stroke="url(#l)" stroke-width="1.4"/></svg>`
  );
}
