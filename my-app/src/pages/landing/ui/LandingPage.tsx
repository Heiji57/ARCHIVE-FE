import { useEffect } from "react"
import type { AppRoute } from "@/app/model/types"
import type { AuthRoute } from "@/app/router/authRoute"
import { LandingNav } from "./LandingNav"
import { LandingHero } from "./LandingHero"
import { LandingDemo } from "./LandingDemo"
import { LandingCloseDay } from "./LandingCloseDay"
import { LandingAi } from "./LandingAi"
import {
  LandingFacts,
  LandingFinal,
  LandingGather,
  LandingKinds,
  LandingStatement,
} from "./LandingSections"
import { LandingFooter } from "./LandingFooter"

/** demo 모드용 hash → AppRoute 매핑 */
function hashToRoute(hash: string): AppRoute {
  switch (hash) {
    case "#todos":
      return "todos"
    case "#retrospectives":
      return "retrospectives"
    case "#settings":
      return "settings"
    default:
      return "calendar"
  }
}

interface LandingPageProps {
  onNavigateAuth: (route: AuthRoute) => void
  onNavigateApp: (route: AppRoute) => void
}

/**
 * 비로그인 랜딩. 한 화면에 하나씩, 스크롤하면 화면 단위로 멈춘다(시안 prototypes/landing/09-motion).
 * 첫 화면 → 문제 → 모으기 → 시연 영상 → 하루 닫기 → 회고 종류 → AI → 확인 → 마지막 → 푸터.
 */
export function LandingPage({ onNavigateAuth, onNavigateApp }: LandingPageProps) {
  /** 화면 단위 스크롤 스냅은 랜딩 마운트 동안만 <html> 에 건다 */
  useEffect(() => {
    document.documentElement.classList.add("lp-snap")
    return () => document.documentElement.classList.remove("lp-snap")
  }, [])

  /** 데모 진입 — 특정 앱 탭으로 */
  const goDemoRoute = (route: AppRoute) => {
    window.history.pushState({}, "", `/?demo=true`)
    onNavigateApp(route)
  }

  /** 데모 진입 — 현재 hash 로 탭 결정 */
  const goDemo = () => goDemoRoute(hashToRoute(window.location.hash))

  return (
    <div className="lp-root">
      <LandingNav onNavigateAuth={onNavigateAuth} />
      <main>
        <LandingHero />
        <LandingStatement />
        <LandingGather />
        <LandingDemo />
        <LandingCloseDay />
        <LandingKinds />
        <LandingAi />
        <LandingFacts />
        <LandingFinal onStart={() => onNavigateAuth("signup")} onDemo={goDemo} />
      </main>
      <LandingFooter onNavigateAuth={onNavigateAuth} onDemo={goDemoRoute} />
    </div>
  )
}
