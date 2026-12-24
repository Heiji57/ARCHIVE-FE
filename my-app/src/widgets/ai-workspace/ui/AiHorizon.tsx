import { useId } from "react";
import { useUserMinutes } from "@/app/providers/useToday";

/** 땅의 둥근 윗선과 빛의 자리. 그림은 2400×500, 윗선은 바닥에서 300px. */
const R = 2300;
const TOP = 200;
const CX = 1200;

/**
 * AI 탭 첫 화면 배경 "지평선": 완만한 땅 너머로 번지는 빛. 빛은 아침엔 왼쪽, 밤엔 오른쪽에 있다(사용자 시각).
 * 장식이라 읽지 않는다.
 */
export function AiHorizon() {
  const minutes = useUserMinutes();
  const id = useId();
  const x = Math.round(CX + ((minutes / 60 - 12) / 12) * 400);
  const y = Math.round(TOP + R - Math.sqrt(R * R - (x - CX) ** 2));
  const at = (rx: number, ry: number) => ({
    gradientUnits: "userSpaceOnUse" as const,
    cx: 0,
    cy: 0,
    r: 1,
    gradientTransform: `translate(${x} ${y}) scale(${rx} ${ry})`,
  });
  const url = (k: string) => `url(#${id}${k})`;
  const earth = { cx: CX, cy: TOP + R, r: R };
  return (
    <div className="aw-bg" aria-hidden="true">
      <svg width="2400" height="500" viewBox="0 0 2400 500">
        <defs>
          <radialGradient id={`${id}sky`} {...at(760, 330)}>
            <stop offset="0" stopColor="#8f9aff" stopOpacity=".55" />
            <stop offset=".28" stopColor="#5e6ad2" stopOpacity=".3" />
            <stop offset=".65" stopColor="#4a4fb0" stopOpacity=".1" />
            <stop offset="1" stopColor="#4a4fb0" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${id}line`} {...at(620, 620)}>
            <stop offset="0" stopColor="#fff" />
            <stop offset=".16" stopColor="#c3c9ff" />
            <stop offset=".55" stopColor="#6d78e0" stopOpacity=".6" />
            <stop offset="1" stopColor="#5e6ad2" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}earth`} gradientUnits="userSpaceOnUse" x1="0" y1={TOP} x2="0" y2="500">
            <stop offset="0" stopColor="#0b0c18" />
            <stop offset=".5" stopColor="#050508" />
            <stop offset="1" stopColor="#000" />
          </linearGradient>
          <filter id={`${id}blur`} filterUnits="userSpaceOnUse" x="0" y="-600" width="2400" height="1800">
            <feGaussianBlur stdDeviation="14" />
          </filter>
        </defs>
        <rect y="-600" width="2400" height="1800" fill={url("sky")} />
        <circle {...earth} fill="none" stroke={url("line")} strokeWidth="22" filter={url("blur")} opacity=".8" />
        <circle {...earth} fill={url("earth")} />
        <circle {...earth} fill="none" stroke={url("line")} strokeWidth="1.6" />
      </svg>
    </div>
  );
}
