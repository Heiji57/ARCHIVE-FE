import "./pet.css";

export type PetState = "idle" | "think" | "done" | "sleep";

interface PetProps {
  size?: number;
  state?: PetState;
  /** 접근성 레이블. aria-hidden="true"로 숨길 때는 생략 가능. */
  "aria-hidden"?: boolean;
}

/**
 * AI 캐릭터 "걷는 A": 두 다리로 선 글자 A 에 눈 두 개. Discord 봇 아이콘(prototypes/discord-bot)과 같은 모양이다.
 * 다른 파일 주석의 "빗금이"는 이 캐릭터의 옛 이름이다.
 * 가만히 있으면 가끔 두리번거리고, 생각 중에는 걷고, 마치면 뛰어오른다(pet.css).
 */
export function Pet({ size = 48, state = "idle", "aria-hidden": hidden }: PetProps) {
  return (
    <svg className={`pet-svg pa st-${state}`} viewBox="0 0 328 328" width={size} height={size} aria-hidden={hidden ? true : undefined}>
      <g className="pa-body">
        <path className="pa-leg pa-l" d="M164 72L70 252" />
        <path className="pa-leg pa-r" d="M164 72L258 252" />
        <path className="pa-mid" d="M164 72L96 202H232Z" />
        <g className="pa-look">
          <g className="pa-eyes">
            <rect x="112" y="119" width="28" height="58" rx="14" />
            <rect x="188" y="119" width="28" height="58" rx="14" />
          </g>
        </g>
      </g>
    </svg>
  );
}
