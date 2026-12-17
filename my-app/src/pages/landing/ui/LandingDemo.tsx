import { useEffect, useRef, useState, type CSSProperties } from "react"
import { useTranslation } from "@/shared/lib/i18n"
import type { TranslationKey } from "@/shared/lib/i18n"
import { landingAsset, tryPlay, useInView, useReducedMotion, useScreenOn } from "./useLandingMotion"

/** 시연 영상(public/landing/demo.mp4, 66초)의 장면 시작 시각(초). 영상을 다시 만들면 같이 고친다. */
const CHAPTERS: Array<{ t: number; label: TranslationKey }> = [
  { t: 0, label: "landingPage.demo.ch.calendar" },
  { t: 6.8, label: "landingPage.demo.ch.todos" },
  { t: 16.4, label: "landingPage.demo.ch.close" },
  { t: 29.3, label: "landingPage.demo.ch.draft" },
  { t: 40.7, label: "landingPage.demo.ch.retros" },
  { t: 51.2, label: "landingPage.demo.ch.ai" },
]

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`

/** 4. 시연 영상: 가운데 액자. 영상을 누르면 멈추고 다시 누르면 재생, 아래 장면 버튼으로 건너뛴다. */
export function LandingDemo() {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  const sectionRef = useScreenOn<HTMLElement>()
  const videoRef = useRef<HTMLVideoElement>(null)
  const visible = useInView(videoRef, 0.35)
  const [playing, setPlaying] = useState(false)
  const [userPaused, setUserPaused] = useState(reduce)
  const [flash, setFlash] = useState(0)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(66)

  // 화면에 보이고 사용자가 멈추지 않았으면 재생
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (visible && !userPaused) tryPlay(v)
    else v.pause()
  }, [visible, userPaused])

  // 재생 중에는 매 프레임 진행 막대를 갱신한다
  useEffect(() => {
    if (!playing) return
    let raf = 0
    const loop = () => {
      const v = videoRef.current
      if (v) setTime(v.currentTime)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  const toggle = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      setUserPaused(false)
      tryPlay(v)
    } else {
      setUserPaused(true)
      v.pause()
    }
    setFlash((n) => n + 1)
  }

  const seek = (s: number) => {
    const v = videoRef.current
    if (!v) return
    v.currentTime = s
    setTime(s)
    setUserPaused(false)
    tryPlay(v)
  }

  let current = 0
  CHAPTERS.forEach((c, i) => {
    if (time >= c.t - 0.05) current = i
  })

  return (
    <section
      ref={sectionRef}
      id="demo"
      className={`lp-screen lp-demo${!playing && userPaused ? " is-paused" : ""}`}
      aria-label={t("landingPage.demo.label")}>
      <div className="lp-demo-in">
        <div className="lp-demo-frame lp-rv">
          <video
            ref={videoRef}
            className="lp-demo-video"
            muted
            loop
            playsInline
            preload="metadata"
            poster={landingAsset("demo-poster.jpg")}
            aria-label={t("landingPage.demo.video")}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 66)}>
            <source src={landingAsset("demo-1280.mp4")} type="video/mp4" media="(max-width: 900px)" />
            <source src={landingAsset("demo.mp4")} type="video/mp4" />
          </video>
          <button
            type="button"
            className="lp-demo-hit"
            aria-label={t(playing ? "landingPage.demo.pause" : "landingPage.demo.play")}
            onClick={toggle}
          />
          <span
            key={flash}
            className={`lp-demo-state${flash ? " is-flash" : ""}`}
            data-state={playing ? "play" : "pause"}
            aria-hidden="true">
            <svg className="lp-i-pause" viewBox="0 0 24 24">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
            <svg className="lp-i-play" viewBox="0 0 24 24">
              <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
            </svg>
          </span>
        </div>
        <ol className="lp-chapters lp-rv" style={{ "--d": 2 } as CSSProperties} aria-label={t("landingPage.demo.chapters")}>
          {CHAPTERS.map((c, i) => {
            const end = CHAPTERS[i + 1]?.t ?? duration
            const p = i < current ? 1 : i > current ? 0 : Math.min(1, Math.max(0, (time - c.t) / (end - c.t)))
            return (
              <li key={c.label}>
                <button
                  type="button"
                  aria-current={i === current ? "true" : undefined}
                  style={{ "--p": p.toFixed(3) } as CSSProperties}
                  onClick={() => seek(c.t)}>
                  <span className="lp-mono">{clock(c.t)}</span>
                  {t(c.label)}
                  <i aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
