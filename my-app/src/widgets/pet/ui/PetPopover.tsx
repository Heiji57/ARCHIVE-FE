import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "@/shared/lib/i18n";
import { Pet } from "./Pet";
import "./pet-popover.css";

/** 현재 경로를 한국어 페이지 이름으로 변환. */
function usePageName(): string {
  const { t } = useTranslation();
  const path = typeof window !== "undefined" ? window.location.pathname : "";
  if (path.includes("calendar") || path === "/") return t("shell.tab.calendar");
  if (path.includes("todos")) return t("shell.tab.todos");
  if (path.includes("retro")) return t("shell.tab.retro");
  if (path.includes("ai")) return t("shell.tab.ai");
  return t("shell.tab.calendar");
}

type PetState = "idle" | "think" | "done" | "sleep";

export interface PetPopoverProps {
  /**
   * 실제 모드: 부탁 보내기. 화면을 옮기지 않고 이 카드 안에서 대화한다(대화는 서버에 저장돼 AI 탭에도 남음).
   * 없으면 데모 대본.
   */
  onAsk?: (text: string) => void;
  /** 실제 모드: AI 가 답을 만드는 중(빗금이가 "생각하는 중" 움직임을 계속 보인다). */
  busy?: boolean;
  /** 실제 모드: 카드 안에 그릴 대화(질문·진행·답·제안). 비어 있으면 빠른 질문 버튼을 보인다. */
  thread?: ReactNode;
  /** 머리줄 오른쪽 추가 버튼(새 대화, AI 탭에서 보기). */
  actions?: ReactNode;
  /**
   * 화면에서 숨김(AI 탭). 숨겨도 그리기는 계속해서 진행 중인 대화·상태를 잃지 않는다.
   */
  hidden?: boolean;
}

/**
 * 빗금이 버튼 + 팝오버 카드.
 * - 오른쪽 아래 고정 위치
 * - Ctrl+/ 단축키로 열고 닫기
 * - AI 가 일하는 동안에는 바깥을 눌러도 카드를 닫지 않는다(시안 pet.js). 닫아도 버튼이 계속 움직인다.
 * - 카드를 닫은 사이 답이 오면 버튼에 점을 띄운다.
 * - prefers-reduced-motion 반영은 pet.css에서
 */
export function PetPopover({ onAsk, busy = false, thread, actions, hidden = false }: PetPopoverProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [demoState, setDemoState] = useState<PetState>("idle");
  /** 실제 모드: 일을 마친 직후 잠깐 "done"(뛰어오르기). */
  const [justDone, setJustDone] = useState(false);
  const [unread, setUnread] = useState(false);
  const live = !!onAsk;
  /** 숨김(AI 탭) 중에는 열려 있던 카드도 보이지 않은 것으로 친다. */
  const shown = open && !hidden;
  const petState: PetState = live ? (busy ? "think" : justDone ? "done" : "idle") : demoState;
  const inputRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const pageName = usePageName();

  // 실제 모드: 일이 끝난 순간 잠깐 done(뛰어오르기), 카드가 닫혀 있었으면 점 표시.
  // (렌더 중 이전 값과 비교해 상태를 맞추는 패턴 — effect 에서 setState 하지 않는다)
  const [prevBusy, setPrevBusy] = useState(busy);
  if (prevBusy !== busy) {
    setPrevBusy(busy);
    if (prevBusy && !busy) {
      setJustDone(true);
      if (!shown) setUnread(true);
    }
  }
  useEffect(() => {
    if (!justDone) return;
    const id = window.setTimeout(() => setJustDone(false), 1600);
    return () => window.clearTimeout(id);
  }, [justDone]);

  // 열거나 닫으면 점은 지운다(열면 읽은 것, 닫을 때는 이미 열려 있었음).
  const toggle = useCallback(() => {
    setOpen((v) => !v);
    setUnread(false);
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    btnRef.current?.focus();
  }, []);

  // Ctrl+/ 단축키
  useEffect(() => {
    if (hidden) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "/") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "Escape" && shown) {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [toggle, close, shown, hidden]);

  // 열리면 입력 포커스
  useEffect(() => {
    if (shown) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [shown]);

  // 카드 바깥 클릭 시 닫기(AI 가 일하는 동안은 진행을 볼 수 있게 열어 둔다)
  useEffect(() => {
    if (!shown || busy) return;
    const onClickOutside = (e: MouseEvent) => {
      if (
        cardRef.current &&
        !cardRef.current.contains(e.target as Node) &&
        !btnRef.current?.contains(e.target as Node)
      ) {
        close();
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [shown, close, busy]);

  // 대화가 늘면(내용 높이가 바뀌면) 카드 스레드 맨 아래로. 읽으려고 올려 둔 위치는 내용이 그대로면 두고.
  const threadRef = useRef<HTMLDivElement>(null);
  const threadH = useRef(0);
  useEffect(() => {
    const el = threadRef.current;
    if (!el || !shown) {
      threadH.current = 0;
      return;
    }
    if (el.scrollHeight !== threadH.current) {
      threadH.current = el.scrollHeight;
      el.scrollTop = el.scrollHeight;
    }
  });

  const suggestions = [
    t("ai.hatch.sug1"),
    t("ai.hatch.sug2"),
    t("ai.hatch.sug3"),
  ];

  const handleSend = useCallback(() => {
    // 답을 만드는 중에는 보내지 않는다(Enter 포함).
    if (!input.trim() || busy) return;
    // 실제 모드: 이 카드 안에서 서버 대화로 보낸다(화면은 그대로). 대화는 AI 탭 목록에도 남는다.
    if (onAsk) {
      onAsk(input.trim());
      setInput("");
      return;
    }
    setDemoState("think");
    setInput("");
    // 데모: 짧은 지연 후 done
    setTimeout(() => setDemoState("done"), 1600);
  }, [input, onAsk, busy]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="pet-wrap" data-st={petState} hidden={hidden}>
      {/* 팝오버 카드 */}
      {shown && (
        <div
          ref={cardRef}
          className="pet-card"
          role="dialog"
          aria-label={t("ai.hatch.dialog")}
          aria-modal="true"
        >
          <div className="pet-h">
            <b>빗금이</b>
            <small>{t("ai.hatch.page").replace("{page}", pageName)}</small>
            {actions}
            <button
              type="button"
              className="pet-tx"
              onClick={close}
              aria-label={t("ai.hatch.hide")}
            >
              {t("ai.hatch.hide")}
            </button>
            <button
              type="button"
              className="pet-x"
              onClick={close}
              aria-label={t("ai.hatch.close")}
            >
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div ref={threadRef} className="pet-th" aria-live="polite">
            {live ? thread : null}
            {!live && petState === "think" && (
              <article className="pet-t">
                <p className="pet-b">생각하는 중…</p>
              </article>
            )}
            {!live && petState === "done" && (
              <article className="pet-t">
                <p className="pet-y">
                  할 일을 추가하거나 옮기고, 회고 초안을 쓸 수 있어요. AI 탭에서 더 자세히 볼 수 있어요.
                </p>
              </article>
            )}
          </div>

          <div className="pet-low">
            {(live ? !thread : petState === "idle") && (
              <div className="pet-qs">
                {suggestions.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => setInput(sug)}
                  >
                    {sug}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pet-in">
            <input
              ref={inputRef}
              id="pet-input"
              type="text"
              autoComplete="off"
              placeholder={t("ai.hatch.placeholder")}
              aria-label={t("ai.hatch.placeholder")}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button
              type="button"
              className="pet-go"
              onClick={handleSend}
              disabled={busy}
              aria-label={t("ai.send")}
            >
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 19V5M6 11l6-6 6 6" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* 빗금이 버튼 */}
      <button
        ref={btnRef}
        type="button"
        className="pet-btn"
        data-st={petState}
        data-unread={(unread && !shown) || undefined}
        onClick={toggle}
        aria-label={t("ai.hatch.label")}
        aria-expanded={shown}
        title={busy ? t("ai.thinking") : t("ai.hatch.tip.ctrl")}
      >
        <Pet size={40} aria-hidden={true} state={petState} />
      </button>
    </div>
  );
}
