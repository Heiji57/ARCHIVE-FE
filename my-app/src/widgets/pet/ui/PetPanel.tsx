import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { ArrowUp, X } from "lucide-react";
import { useTranslation } from "@/shared/lib/i18n";
import { useSteadyState, type PetState } from "../model/petState";
import { Pet } from "./Pet";
import "./pet-panel.css";

export interface PetPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 오른쪽 줄이 있는 화면(캘린더, 할 일)인지. 있으면 버튼이 그 줄에 들어가고 패널은 줄 왼쪽에 앉는다. */
  docked: boolean;
  /** 화면에서 숨김(AI 탭). 숨겨도 그리기는 계속해서 진행 중인 대화·상태를 잃지 않는다. */
  hidden?: boolean;
  /** AI 가 답을 만드는 중. 그동안 보내지 않는다. */
  busy?: boolean;
  /** 답을 만드는 중(보내는 중은 빼고). 끝나면 "마침"으로 친다. 없으면 busy. */
  working?: boolean;
  /** 마지막 일이 실패로 끝났는지 — 마침 대신 실패 동작을 한다. */
  failed?: boolean;
  /** 답을 만드는 동안의 동작(찾아보기, 읽기, 쓰기 …). 없으면 생각하는 중. */
  doing?: PetState;
  /** 제안을 적용하거나 되돌리는 동작과 그 결과. 다른 것보다 먼저 보인다. */
  act?: PetState | null;
  /** 사용자의 대답을 기다리는 중. */
  waiting?: boolean;
  /** 데모 대본의 상태. 없으면 위 값들로 정한다. */
  state?: PetState;
  /** 대화. 비어 있으면 인사와 부탁 예시를 보인다. */
  thread: ReactNode;
  /** 새 내용이 오면 바뀌는 값. 바뀔 때만 대화를 내린다. */
  scrollKey?: string;
  /** 머리줄 오른쪽 추가 버튼(새 대화, AI 탭에서 보기). */
  actions?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  placeholder: string;
  maxLength?: number;
  /** 입력칸 안, 보내기 왼쪽 버튼(답 적기와 다른 부탁을 오간다). */
  inputExtra?: ReactNode;
}

/** 위에 떠 있는 창(확인 창, 설정)이 있는지 — 그 창의 Esc 로 패널까지 닫히지 않게. */
const hasModalOver = () => !!document.querySelector('[aria-modal="true"], dialog[open]');

/**
 * 빗금이: 버튼 + 오른쪽 옆자리 패널. 본문을 가리지 않고 같이 쓰므로 바깥을 눌러도 닫지 않는다.
 * - 자리(격자 칸)는 셸이 비운다(ShellPage data-pet). 좁은 화면은 본문 위에 겹쳐 연다.
 * - Ctrl+/ 로 열고 닫기, 패널 안에서 Esc 로 닫기.
 * - 닫은 사이 답이 오면 버튼에 점을 띄운다.
 */
export function PetPanel({
  open,
  onOpenChange,
  docked,
  hidden = false,
  busy = false,
  working = busy,
  failed = false,
  doing = "think",
  act = null,
  waiting = false,
  state,
  thread,
  scrollKey,
  actions,
  value,
  onChange,
  onSend,
  placeholder,
  maxLength,
  inputExtra,
}: PetPanelProps) {
  const { t } = useTranslation();
  /** 일이 끝난 직후 잠깐 보이는 결과(마침이면 뛰기, 실패면 도리도리). */
  const [ended, setEnded] = useState<"done" | "fail" | null>(null);
  const [unread, setUnread] = useState(false);
  /** 숨김(AI 탭) 중에는 열려 있던 패널도 보이지 않은 것으로 친다. */
  const shown = open && !hidden;
  const petState = useSteadyState(state ?? act ?? (busy ? doing : (ended ?? (waiting ? "ask" : "idle"))));
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  // 렌더 중 이전 값과 비교해 상태를 맞춘다(effect 에서 setState 하지 않는다).
  const [prevWorking, setPrevWorking] = useState(working);
  if (prevWorking !== working) {
    setPrevWorking(working);
    if (prevWorking && !working) {
      setEnded(failed ? "fail" : "done");
      if (!shown) setUnread(true);
    }
  }
  if (shown && unread) setUnread(false);
  useEffect(() => {
    if (!ended) return;
    const id = window.setTimeout(() => setEnded(null), 1600);
    return () => window.clearTimeout(id);
  }, [ended]);

  const show = useCallback(() => {
    onOpenChange(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [onOpenChange]);
  const close = useCallback(() => {
    onOpenChange(false);
    requestAnimationFrame(() => btnRef.current?.focus());
  }, [onOpenChange]);

  useEffect(() => {
    if (hidden) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "/") {
        e.preventDefault();
        if (shown) close();
        else show();
      }
      // 옆자리 패널이라 다른 곳에서 누른 Esc 는 그곳의 것이다. 한글을 조합하는 중의 Esc 도 아니다.
      if (e.key === "Escape" && !e.isComposing && panelRef.current?.contains(document.activeElement) && !hasModalOver()) {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [close, show, shown, hidden]);

  // 새 내용이 오거나 패널을 열면 대화를 맨 아래로.
  useEffect(() => {
    if (!shown || !threadRef.current) return;
    threadRef.current.scrollTop = threadRef.current.scrollHeight;
    // 누른 버튼(보기, 건너뛰기)이 사라져 갈 곳을 잃은 키보드는 입력칸으로. 손가락으로 쓰는 기기는 자판이 올라오므로 두지 않는다.
    if (document.activeElement === document.body && window.matchMedia("(hover: hover)").matches && !hasModalOver())
      inputRef.current?.focus({ preventScroll: true });
  }, [shown, scrollKey]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!busy) onSend();
    }
  };

  return (
    <div className="pet-wrap" data-st={petState} data-docked={docked || undefined} data-open={shown || undefined} hidden={hidden}>
      {shown ? (
        <aside ref={panelRef} className="pet-panel" aria-label={t("ai.hatch.name")}>
          <header className="pet-h">
            <Pet size={36} aria-hidden state={petState} />
            <h2>{t("ai.hatch.name")}</h2>
            {actions}
            <button type="button" className="pet-ib" onClick={close} title={t("ai.hatch.close")} aria-label={t("ai.hatch.close")}>
              <X size={18} aria-hidden="true" />
            </button>
          </header>

          <div ref={threadRef} className="pet-th" aria-live="polite">
            {thread ?? (
              <div className="pet-home">
                <p className="pet-hi">{t("ai.hatch.hello")}</p>
                <ul className="pet-sug">
                  {[t("ai.hatch.sug1"), t("ai.hatch.sug2"), t("ai.hatch.sug3")].map((sug) => (
                    <li key={sug}>
                      <button
                        type="button"
                        onClick={() => {
                          onChange(sug);
                          inputRef.current?.focus();
                        }}
                      >
                        {sug}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <Horizon />
          <form
            className="pet-in"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) onSend();
            }}
          >
            <textarea
              ref={inputRef}
              id="pet-input"
              rows={1}
              autoComplete="off"
              placeholder={placeholder}
              aria-label={placeholder}
              maxLength={maxLength}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={onKeyDown}
            />
            {inputExtra}
            <button type="submit" className="pet-go" data-on={(!!value.trim() && !busy) || undefined} disabled={busy} aria-label={t("ai.send")}>
              <ArrowUp size={18} aria-hidden="true" />
            </button>
          </form>
        </aside>
      ) : (
        <button
          ref={btnRef}
          type="button"
          className="pet-btn"
          data-st={petState}
          data-unread={unread || undefined}
          onClick={show}
          aria-label={t("ai.hatch.label")}
          aria-expanded={false}
          title={busy ? t("ai.thinking") : t("ai.hatch.tip.ctrl")}
        >
          <Pet size={docked ? 32 : 40} aria-hidden state={petState} />
        </button>
      )}
    </div>
  );
}

/** 입력칸 위로 번지는 얇은 지평선 빛(장식). */
function Horizon() {
  const id = useId();
  return (
    <svg className="pet-sky" viewBox="0 0 400 56" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}g`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(200 44) scale(210 44)">
          <stop offset="0" stopColor="#86a6e6" stopOpacity=".34" />
          <stop offset=".4" stopColor="#4c62ac" stopOpacity=".16" />
          <stop offset="1" stopColor="#4c62ac" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}l`}>
          <stop offset="0" stopColor="#4c62ac" stopOpacity="0" />
          <stop offset=".5" stopColor="#f1f6ff" />
          <stop offset="1" stopColor="#4c62ac" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0 52Q200 36 400 52V0H0Z" fill={`url(#${id}g)`} />
      <path d="M0 52Q200 36 400 52" fill="none" stroke={`url(#${id}l)`} strokeWidth="1.4" />
    </svg>
  );
}
