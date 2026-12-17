import type { CSSProperties } from "react"
import { useTranslation } from "@/shared/lib/i18n"
import type { TranslationKey } from "@/shared/lib/i18n"
import { useScreenOn } from "./useLandingMotion"

/** 화면 단위로 끊어 보는 랜딩의 짧은 섹션들(문제, 모으기, 회고 종류, 확인, 마지막). */

const vars = (v: Record<string, number | string>) => v as CSSProperties

/** 두 줄 제목: 줄마다 아래에서 올라온다. */
function TwoLines({ a, b }: { a: string; b: string }) {
  return (
    <>
      <span className="lp-ln">
        <span>{a}</span>
      </span>
      <span className="lp-ln">
        <span>{b}</span>
      </span>
    </>
  )
}

/** 2. 문제: 큰 문장의 단어가 차례로 밝아진다. */
export function LandingStatement() {
  const { t } = useTranslation()
  const ref = useScreenOn<HTMLElement>()
  const words = t("landingPage.why.statement").split(/\s+/)
  return (
    <section ref={ref} id="why" className="lp-screen lp-say" aria-label={t("landingPage.why.label")}>
      <div className="lp-container">
        <p className="lp-statement">
          {words.flatMap((w, i) => [
            i ? " " : null,
            <span key={i} className="lp-word" style={vars({ "--i": i })}>
              {w}
            </span>,
          ])}
        </p>
      </div>
    </section>
  )
}

/** 3. 모으기: 문구만, 줄마다 올라온다. */
export function LandingGather() {
  const { t } = useTranslation()
  const ref = useScreenOn<HTMLElement>()
  return (
    <section ref={ref} className="lp-screen lp-gather" aria-labelledby="lp-gather-h">
      <div className="lp-container lp-gather-in">
        <h2 id="lp-gather-h">
          <TwoLines a={t("landingPage.gather.line1")} b={t("landingPage.gather.line2")} />
        </h2>
        <p className="lp-gather-sub">{t("landingPage.gather.sub")}</p>
      </div>
    </section>
  )
}

const KINDS: Array<{ id: "daily" | "weekly" | "monthly" | "yearly"; tag: TranslationKey; color: string }> = [
  { id: "daily", tag: "retro.kind.daily", color: "var(--l-kind-d)" },
  { id: "weekly", tag: "retro.kind.weekly", color: "var(--l-kind-w)" },
  { id: "monthly", tag: "retro.kind.monthly", color: "var(--l-kind-m)" },
  { id: "yearly", tag: "retro.kind.yearly", color: "var(--l-kind-y)" },
]

/** 6. 회고가 쌓인다: 앱의 회고 카드 네 장이 한 덩어리에서 펼쳐진다. */
export function LandingKinds() {
  const { t } = useTranslation()
  const ref = useScreenOn<HTMLElement>()
  return (
    <section ref={ref} className="lp-screen lp-kinds" aria-labelledby="lp-kinds-h">
      <div className="lp-container lp-kinds-in">
        <h2 id="lp-kinds-h" className="lp-rv">
          {t("landingPage.kinds.line1")}
          <br />
          {t("landingPage.kinds.line2")}
        </h2>
        <ol className="lp-deck">
          {KINDS.map((k, n) => (
            <li key={k.id} style={vars({ "--n": n, "--k": k.color })}>
              <span className="lp-deck-tag">{t(k.tag)}</span>
              <b>{t(`landingPage.kinds.${k.id}.title` as TranslationKey)}</b>
              <p>{t(`landingPage.kinds.${k.id}.desc` as TranslationKey)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

const FACTS = ["github", "gcal", "export", "trash", "lang", "demo"] as const

/** 8. 가입 전에 확인하세요. */
export function LandingFacts() {
  const { t } = useTranslation()
  const ref = useScreenOn<HTMLElement>()
  return (
    <section ref={ref} className="lp-screen lp-facts" aria-labelledby="lp-facts-h">
      <div className="lp-container lp-facts-in">
        <h2 id="lp-facts-h" className="lp-rv">
          {t("landingPage.facts.title")}
        </h2>
        <ul className="lp-fact-grid">
          {FACTS.map((id, i) => (
            <li key={id} className="lp-rv" style={vars({ "--d": i + 1 })}>
              <b>{t(`landingPage.facts.${id}.t` as TranslationKey)}</b>
              <p>{t(`landingPage.facts.${id}.d` as TranslationKey)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

interface LandingFinalProps {
  onStart: () => void
  onDemo: () => void
}

/** 9. 마지막: 가운데 큰 문구와 시작 버튼. */
export function LandingFinal({ onStart, onDemo }: LandingFinalProps) {
  const { t } = useTranslation()
  const ref = useScreenOn<HTMLElement>()
  return (
    <section ref={ref} id="cta" className="lp-screen lp-final" aria-labelledby="lp-final-h">
      <div className="lp-container lp-final-in">
        <h2 id="lp-final-h">
          <TwoLines a={t("landingPage.final.line1")} b={t("landingPage.final.line2")} />
        </h2>
        <div className="lp-actions lp-rv" style={vars({ "--d": 3 })}>
          <button type="button" className="lp-btn" onClick={onStart}>
            {t("landingPage.final.start")}
          </button>
          <button type="button" className="lp-btn lp-btn--quiet" onClick={onDemo}>
            {t("landing.cta.demo")}
          </button>
        </div>
      </div>
    </section>
  )
}
