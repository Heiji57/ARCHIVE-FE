import { useEffect, useRef, type CSSProperties, type ReactNode } from "react"
import { useTranslation } from "@/shared/lib/i18n"
import { landingAsset, tryPlay, useInView, useReducedMotion, useScreenOn } from "./useLandingMotion"

/**
 * 첫 화면: 어둡게 깐 실제 화면 영상 위에 가운데 큰 제목.
 * 제목은 윤곽선으로 올라온 뒤 아랫줄 → 윗줄 순서로 어절마다 채워진다(--i 등장 순서, --f 채움 순서).
 */
export function LandingHero() {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  const sectionRef = useScreenOn<HTMLElement>(true)
  const videoRef = useRef<HTMLVideoElement>(null)
  const visible = useInView(videoRef, 0.35)

  const line1 = t("landingPage.hero.line1").split(/\s+/)
  const line2 = t("landingPage.hero.line2").split(/\s+/)

  // 화면에 보일 때만 재생. 움직임 줄이기면 멈춘 첫 장면(poster)만 보인다.
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (reduce || !visible) {
      v.pause()
      return
    }
    tryPlay(v)
    // 자동 재생이 막힌 브라우저: 첫 조작 때 한 번 더 시도한다.
    const kick = () => {
      if (v.paused) tryPlay(v)
    }
    const evs = ["pointerdown", "keydown", "wheel", "touchstart"] as const
    evs.forEach((ev) => window.addEventListener(ev, kick, { once: true, passive: true }))
    return () => evs.forEach((ev) => window.removeEventListener(ev, kick))
  }, [reduce, visible])

  const word = (w: string, i: number, f: number) => (
    <span key={`${i}-${w}`} className="lp-hero-w" style={{ "--i": i, "--f": f } as CSSProperties}>
      {w}
    </span>
  )
  const withSpaces = (nodes: ReactNode[]) =>
    nodes.flatMap((n, k) => (k ? [" ", n] : [n]))

  return (
    <section ref={sectionRef} className="lp-screen lp-hero" aria-labelledby="lp-hero-h">
      <div className="lp-hero-bg">
        <video
          ref={videoRef}
          className="lp-hero-video"
          autoPlay={!reduce}
          muted
          loop
          playsInline
          preload="auto"
          poster={landingAsset("demo-poster.jpg")}
          aria-hidden="true">
          <source src={landingAsset("demo-bg.mp4")} type="video/mp4" />
        </video>
        <div className="lp-hero-scrim" aria-hidden="true" />
      </div>
      <div className="lp-container lp-hero-in">
        <h1 id="lp-hero-h">
          <span className="lp-hero-line">
            {withSpaces(line1.map((w, k) => word(w, k, line2.length + k)))}
          </span>
          <span className="lp-hero-line">
            {withSpaces(line2.map((w, k) => word(w, line1.length + k, k)))}
          </span>
        </h1>
        <p className="lp-hero-sub">{t("landingPage.hero.sub")}</p>
      </div>
      <a className="lp-cue" href="#why">
        <span>{t("landingPage.hero.cue")}</span>
        <i aria-hidden="true" />
      </a>
    </section>
  )
}
