import { Suspense, lazy, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLandingCopy } from './copy'
import { Hero } from './Hero'
import { LandingLanguageSwitcher, LogoMark } from './parts'
import { hasStoredSession } from './session'
import './landing.css'

const loadBelowFold = () => import('./BelowFold')
const BelowFold = lazy(() => loadBelowFold().then((m) => ({ default: m.BelowFold })))
const Footer = lazy(() => loadBelowFold().then((m) => ({ default: m.Footer })))

/**
 * Public landing page `/` (landing-prototype/index.html). Blocks in the
 * prototype's order: header, hero, how it works (with the animation), example
 * object, trust and data, price, FAQ, final call to action, footer.
 *
 * Loaded as its own chunk. The hero has no animation and no Supabase; the
 * blocks below it come in a second chunk right after, so the first screen
 * paints sooner on slow phones.
 */
export function LandingPage() {
  const { copy, locale } = useLandingCopy()
  const n = copy.nav
  // signed in on this browser: the header leads to the sites, not to the sign-in form (QA R1-38, 05-5)
  const [signedIn] = useState(hasStoredSession)

  return (
    <div className="lp">
      <header className="nav">
        <div className="in">
          <a className="logo" href="#top" aria-label={n.home}>
            <LogoMark />
            {/* below 480 px only the mark: language and «Войти» never get squeezed (the link keeps its label) */}
            <span className="word">BuildProof</span>
          </a>
          {/* the theme lives in the footer: the header keeps logo, language, «Войти» and the CTA on one line,
              nothing cut at 360–1440 px (owner 2026-12-02) */}
          <LandingLanguageSwitcher locale={locale} label={n.language} />
          <Link className="login" to={signedIn ? '/dashboard' : '/login'} data-landing-signed-in={signedIn ? '' : undefined}>
            {signedIn ? n.toSites : n.login}
          </Link>
          <Link className="btn btn-main btn-sm" to="/access">
            {n.cta}
          </Link>
        </div>
        {copy.meta.fallbackNote && (
          <div className="langnote" role="note">
            <div className="in">{copy.meta.fallbackNote}</div>
          </div>
        )}
      </header>

      <main id="top">
        <Hero copy={copy} locale={locale} />
        <Suspense fallback={<div className="below-fold-pending" />}>
          <BelowFold copy={copy} locale={locale} />
        </Suspense>
      </main>
      <Suspense fallback={null}>
        <Footer copy={copy} />
      </Suspense>
    </div>
  )
}
