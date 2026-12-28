import type { PetState } from "../model/petState";
import "./pet.css";

interface PetProps {
  size?: number;
  state?: PetState;
  /** 접근성 레이블. aria-hidden="true"로 숨길 때는 생략 가능. */
  "aria-hidden"?: boolean;
}

/**
 * AI 캐릭터 "걷는 A": 두 다리로 선 둥근 글자 A 에 눈 두 개. Discord 봇 아이콘(prototypes/discord-bot)과 같은 모양이다.
 * 다른 파일 주석의 "빗금이"는 이 캐릭터의 옛 이름이다.
 * 하는 일(state)마다 움직임이 다르다(pet.css). 다리는 머리 원의 중심(164,112)으로 돌아 머리와 옆선이 어긋나지 않는다.
 */
export function Pet({ size = 48, state = "idle", "aria-hidden": hidden }: PetProps) {
  return (
    <svg className={`pet-svg pa st-${state}`} viewBox="0 0 328 328" width={size} height={size} aria-hidden={hidden ? true : undefined}>
      {/* 적용할 때 머리로 들어가고, 되돌릴 때 나오는 카드. 몸 뒤에 그려 들어가면 가려진다 */}
      <g className="pa-card">
        <rect x="114" y="56" width="100" height="72" rx="16" />
        <path d="M138 92H190" />
      </g>
      <g className="pa-body">
        <path className="pa-l" d="M164 112L91.3 55.6A560 560 0 0 0 5 214.6A71 71 0 0 0 72 309A71 71 0 0 0 115.7 293.9C144.1 271.8 144 244 164 244Z" />
        <path className="pa-r" d="M164 112L236.7 55.6A560 560 0 0 1 323 214.6A71 71 0 0 1 256 309A71 71 0 0 1 212.3 293.9C183.9 271.8 184 244 164 244Z" />
        <circle cx="164" cy="112" r="92" />
        <circle cx="164" cy="186" r="57" />
        <g className="pa-look">
          <g className="pa-eyes">
            <rect x="107" y="97" width="34" height="58" rx="17" />
            <rect x="187" y="97" width="34" height="58" rx="17" />
          </g>
          {/* 마쳤을 때의 웃는 눈 */}
          <path className="pa-joy" d="M103 138Q124 98 145 138M183 138Q204 98 225 138" />
        </g>
        {/* 쓰는 중: A 의 가로획이 왼쪽부터 그어진다 */}
        <path className="pa-bar" d="M108 200H220" pathLength="1" />
      </g>
    </svg>
  );
}
