import { useEffect, useState } from "react"
import type { AuthRoute } from "@/app/router/authRoute"
import { AppLogo } from "@/shared/ui"
import { useTranslation } from "@/shared/lib/i18n"
import { LocaleToggle } from "@/widgets/auth"

interface LandingNavProps {
  onNavigateAuth: (route: AuthRoute) => void
}

const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" })

/** 화면 끝까지 넓은 고정 내비. 첫 화면 위에서는 투명하고, 내려가면 바탕을 깐다. */
export function LandingNav({ onNavigateAuth }: LandingNavProps) {
  const { t } = useTranslation()
  const [solid, setSolid] = useState(false)

  useEffect(() => {
    const on = () => setSolid(window.scrollY > window.innerHeight * 0.5)
    on()
    window.addEventListener("scroll", on, { passive: true })
    return () => window.removeEventListener("scroll", on)
  }, [])

  return (
    <header className={`lp-nav${solid ? " is-solid" : ""}`}>
      <div className="lp-nav-in">
        <button type="button" className="lp-brand" onClick={scrollToTop} aria-label="A.R.C.H.I.V.E">
          <AppLogo className="lp-brand-mark" />
          <span className="lp-brand-name">A.R.C.H.I.V.E</span>
        </button>
        <nav className="lp-nav-actions" aria-label="Primary">
          <LocaleToggle className="lp-lang-toggle" buttonClassName="lp-lang-btn" />
          <button type="button" className="lp-link" onClick={() => onNavigateAuth("login")}>
            {t("landing.nav.login")}
          </button>
          <button
            type="button"
            className="lp-btn lp-btn--sm"
            onClick={() => onNavigateAuth("signup")}>
            {t("landing.nav.start")}
          </button>
        </nav>
      </div>
    </header>
  )
}
