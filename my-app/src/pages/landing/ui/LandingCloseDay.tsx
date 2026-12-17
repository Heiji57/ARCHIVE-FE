import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react"
import { useTranslation } from "@/shared/lib/i18n"
import type { TranslationKey } from "@/shared/lib/i18n"
import { isShown, SHOWN_STEPS, useReducedMotion, useScreenOn } from "./useLandingMotion"

/** 단계마다 머무는 시간(ms). 0: 남은 일 정하기, 1: 초안 써지기, 2: 저장됨 */
const STEP_MS = [3400, 4400, 3000]
const STEPS: Array<{ t: TranslationKey; d: TranslationKey }> = [
  { t: "landingPage.close.step1.t", d: "landingPage.close.step1.d" },
  { t: "landingPage.close.step2.t", d: "landingPage.close.step2.d" },
  { t: "landingPage.close.step3.t", d: "landingPage.close.step3.d" },
]
const ITEMS: Array<{ label: TranslationKey; done?: boolean }> = [
  { label: "landingPage.close.board.item1" },
  { label: "landingPage.close.board.item2", done: true },
  { label: "landingPage.close.board.item3" },
  { label: "landingPage.close.board.item4" },
]

/**
 * 5. 닫으면 회고가 됩니다: 하루 마무리 창 → 회고 초안 → 저장 알림이 화면 안에 있는 동안 저절로 넘어간다.
 * 화면 밖으로 나가면 1단계로 돌려 두어, 다시 들어오면 처음부터 시작한다.
 */
export function LandingCloseDay() {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  const sectionRef = useScreenOn<HTMLElement>()
  const [inView, setInView] = useState(false)
  const running = inView && !reduce
  const [step, setStep] = useState(reduce ? 1 : 0)
  const [play, setPlay] = useState(0) // 1단계 표시 애니메이션을 다시 돌리는 번호
  const tabsRef = useRef<Array<HTMLButtonElement | null>>([])

  const go = (k: number, focus = false) => {
    setStep(k)
    if (k === 0) setPlay((n) => n + 1)
    if (focus) tabsRef.current[k]?.focus()
  }

  // 화면에 들어오면 1단계부터, 나가면 1단계로 되돌려 둔다
  useEffect(() => {
    const el = sectionRef.current
    if (!el || reduce) return
    let shown = false
    const io = new IntersectionObserver(
      ([e]) => {
        const now = isShown(e, 0.5)
        if (now === shown) return // 같은 쪽에서 threshold 만 넘나든 것
        shown = now
        setInView(now)
        setStep(0)
        setPlay((n) => (now ? n + 1 : 0))
      },
      { threshold: SHOWN_STEPS },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [sectionRef, reduce])

  // 단계 자동 진행
  useEffect(() => {
    if (!running) return
    const id = window.setTimeout(() => {
      const next = (step + 1) % 3
      setStep(next)
      if (next === 0) setPlay((n) => n + 1)
    }, STEP_MS[step])
    return () => window.clearTimeout(id)
  }, [running, step, play])

  const onKey = (e: KeyboardEvent, i: number) => {
    const n = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[e.key]
    if (n) {
      e.preventDefault()
      go((i + n + 3) % 3, true)
    } else if (e.key === "Home") {
      e.preventDefault()
      go(0, true)
    } else if (e.key === "End") {
      e.preventDefault()
      go(2, true)
    }
  }

  const doc: Array<{ text: string; cls?: string; dim?: string }> = [
    { text: t("landingPage.close.draft.heading"), cls: "h" },
    { text: t("landingPage.close.draft.doneLabel"), cls: "g" },
    { text: `- ${t("landingPage.close.draft.done1")}` },
    { text: `- ${t("landingPage.close.draft.done2")}` },
    { text: `- ${t("landingPage.close.draft.done3")}` },
    { text: t("landingPage.close.draft.commitsLabel"), cls: "g" },
    { text: `- ${t("landingPage.close.draft.commit1")} `, dim: "(archive-fe)" },
    { text: `- ${t("landingPage.close.draft.commit2")} `, dim: "(archive-fe)" },
    { text: t("landingPage.close.draft.learnedLabel"), cls: "g" },
  ]

  return (
    <section ref={sectionRef} className="lp-screen lp-close" aria-labelledby="lp-close-h">
      <div className="lp-container lp-split">
        <div className="lp-split-text">
          <h2 id="lp-close-h">
            {t("landingPage.close.line1")}
            <br />
            {t("landingPage.close.line2")}
          </h2>
          <div className="lp-steps" role="tablist" aria-label={t("landingPage.close.steps")}>
            {STEPS.map((s, i) => (
              <button
                key={s.t}
                ref={(el) => {
                  tabsRef.current[i] = el
                }}
                type="button"
                role="tab"
                aria-selected={step === i}
                tabIndex={step === i ? 0 : -1}
                className={running && step === i ? "is-timing" : undefined}
                style={{ "--step-ms": `${STEP_MS[i]}ms` } as CSSProperties}
                onClick={() => go(i)}
                onKeyDown={(e) => onKey(e, i)}>
                <span className="lp-step-n lp-mono">{i + 1}</span>
                <span>
                  <b>{t(s.t)}</b>
                  <small>{t(s.d)}</small>
                </span>
                {/* key 로 다시 그려 진행 막대를 처음부터 채운다 */}
                <i key={`${step}-${play}`} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
        <div className={`lp-board${play ? " is-play" : ""}`} data-step={step}>
          <div className="lp-panel lp-p-close">
            <p className="lp-p-title">{t("landingPage.close.board.title")}</p>
            <p className="lp-p-meta">{t("landingPage.close.board.meta")}</p>
            {/* play 가 바뀌면 목록을 새로 그려 표시(pill) 등장 애니메이션을 처음부터 돌린다 */}
            <ul key={play} className="lp-decide">
              {ITEMS.map((it) => (
                <li key={it.label}>
                  <span>{t(it.label)}</span>
                  <em className={`lp-pill${it.done ? " lp-pill--done" : ""}`}>
                    {t(it.done ? "landingPage.close.board.done" : "landingPage.close.board.tomorrow")}
                  </em>
                </li>
              ))}
            </ul>
            <p className="lp-p-btn">
              <span className="lp-fake-btn">{t("landingPage.close.board.makeDraft")}</span>
            </p>
          </div>
          <div className="lp-panel lp-p-draft">
            <p className="lp-p-title">{t("landingPage.close.draft.title")}</p>
            <div className="lp-doc">
              {doc.map((l, i) => (
                <p key={i} className={l.cls} style={{ "--i": i } as CSSProperties}>
                  {l.text}
                  {l.dim && <span className="lp-dim">{l.dim}</span>}
                </p>
              ))}
              <p className="lp-caret" aria-hidden="true" style={{ "--i": doc.length } as CSSProperties} />
            </div>
            <p className="lp-p-btn">
              <span className="lp-fake-btn">{t("landingPage.close.draft.save")}</span>
            </p>
          </div>
          <p className="lp-toast">{t("landingPage.close.toast")}</p>
        </div>
      </div>
    </section>
  )
}
