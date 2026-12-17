import { useEffect, useState } from "react"
import { useTranslation } from "@/shared/lib/i18n"
import { useInView, useReducedMotion, useScreenOn } from "./useLandingMotion"

/**
 * 7. 말로 부탁하면 정리해 둡니다: 부탁 문장이 타이핑되고, 생각 중 표시를 거쳐 답이 나온다.
 * phase 0 빈 대화 → 1 부탁 → 2 생각 중 → 3 답. 화면 밖에서는 늘 0(처음)으로 돌려 둔다.
 */
export function LandingAi() {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  const sectionRef = useScreenOn<HTMLElement>()
  const inView = useInView(sectionRef, 0.5)
  const ask = t("landingPage.ai.ask")
  const [phase, setPhase] = useState(reduce ? 3 : 0)
  const [typed, setTyped] = useState(reduce ? ask.length : 0)
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (reduce) {
      setPhase(3)
      setTyped(ask.length)
      return
    }
    setPhase(0)
    setTyped(0)
    if (!inView) return
    const ids: number[] = []
    const at = (ms: number, fn: () => void) => ids.push(window.setTimeout(fn, ms))
    at(300, () => setPhase(1))
    for (let i = 1; i <= ask.length; i++) at(450 + i * 55, () => setTyped(i))
    const done = 450 + ask.length * 55
    at(done + 300, () => setPhase(2))
    at(done + 1700, () => setPhase(3))
    at(done + 8200, () => setRound((n) => n + 1)) // 다시 처음부터
    return () => ids.forEach((id) => window.clearTimeout(id))
  }, [inView, reduce, ask, round])

  const sugs = ["ai.home.sug.todo", "ai.home.sug.retro", "ai.home.sug.move", "ai.home.sug.meeting"] as const
  const rows = [
    { name: t("landingPage.ai.row1"), clash: t("landingPage.ai.row1.clash"), time: "10:00 ~ 11:00" },
    { name: t("landingPage.ai.row2"), time: "14:00 ~ 15:00" },
    { name: t("landingPage.ai.row3"), time: t("ai.result.allday") },
  ]

  return (
    <section ref={sectionRef} className="lp-screen lp-ai" aria-labelledby="lp-ai-h">
      <div className="lp-container lp-split lp-split--rev">
        <div className="lp-split-text">
          <h2 id="lp-ai-h">
            {t("landingPage.ai.line1")}
            <br />
            {t("landingPage.ai.line2")}
          </h2>
          <p className="lp-lead">{t("landingPage.ai.lead")}</p>
          <ul className="lp-sugs" aria-label={t("landingPage.ai.sugs")}>
            {sugs.map((k) => (
              <li key={k}>{t(k)}</li>
            ))}
          </ul>
        </div>
        <div className="lp-chat" data-phase={phase} aria-live="polite">
          <p className="lp-ask">
            <span>{ask.slice(0, typed)}</span>
          </p>
          <p className="lp-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </p>
          <div className="lp-answer">
            <p className="lp-a-lead">{t("landingPage.ai.answer", { n: rows.length })}</p>
            <table className="lp-rows-t">
              <tbody>
                {rows.map((r) => (
                  <tr key={r.name}>
                    <th scope="row">
                      {r.name}
                      {r.clash && <small>{r.clash}</small>}
                    </th>
                    <td>{t("landingPage.ai.tomorrow")}</td>
                    <td className="lp-mono">{r.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="lp-a-act">
              <span className="lp-fake-btn lp-fake-btn--quiet">{t("ai.act.redo")}</span>
              <span className="lp-fake-btn lp-fake-btn--light">{t("ai.act.add", { n: rows.length })}</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
