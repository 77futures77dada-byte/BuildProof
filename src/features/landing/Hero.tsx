import { Link } from 'react-router-dom'
import type { Locale } from '../../i18n'
import type { LandingCopy } from './copy'
import { DemoHouseAnimation } from './DemoHouseAnimation'
import { PHONE_MEDIA, activeShotTheme, shotSize, shotSrc, type ShotTheme } from './shots'

/**
 * One theme's screenshot of the demo object in the page language (the app on
 * fixtures, docs/screens/landing/capture.mjs): the project header on narrow
 * viewports, the desktop overview otherwise. Only the current language's file
 * is referenced, so no other language is downloaded.
 */
function Shot({ theme, copy, locale }: { theme: ShotTheme; copy: LandingCopy; locale: Locale }) {
  // The shown theme's picture is the largest element of the first screen (LCP): fetch it at once,
  // first in line (QA R1-37: «lazy» delayed it by 1.5 s). The other theme's picture is display: none,
  // stays lazy and never loads.
  const shown = theme === activeShotTheme()
  return (
    <picture className={`shot-${theme}`}>
      <source media={PHONE_MEDIA} srcSet={shotSrc('phone', locale, theme)} {...shotSize('phone', locale)} />
      <img
        src={shotSrc('desktop', locale, theme)}
        {...shotSize('desktop', locale)}
        alt={`${copy.hero.demoTag}. ${copy.hero.shotAlt}`}
        loading={shown ? 'eager' : 'lazy'}
        fetchPriority={shown ? 'high' : 'low'}
        decoding={shown ? 'sync' : 'async'}
      />
    </picture>
  )
}

export function Hero({ copy, locale }: { copy: LandingCopy; locale: Locale }) {
  const h = copy.hero
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="in">
        <div className="hero-copy">
          <h1 id="hero-title">{h.title}</h1>
          <p className="sub">
            {h.subLead} <b>{h.subStrong}</b> {h.subTail}
          </p>
          <div className="ctas">
            <Link className="btn btn-main" to="/access">
              {h.ctaMain}
            </Link>
            <a className="btn btn-ghost" href="#object">
              {h.ctaExample}
            </a>
          </div>
          <p className="trust">
            <b>{h.trustStrong}</b>
            {h.trust}
          </p>
        </div>

        {/* right column: screenshot, then the drawn house under it (columns of about equal height);
            on a phone the same DOM order gives text, buttons, price, screenshot, drawing */}
        <div className="hero-visual">
          <figure className="shot">
            <div className="shot-frame">
              <Shot theme="light" copy={copy} locale={locale} />
              <Shot theme="dark" copy={copy} locale={locale} />
            </div>
            <figcaption>
              <span className="demo-tag">{h.demoTag}</span> {h.shotCaption}
            </figcaption>
          </figure>
          <DemoHouseAnimation copy={copy} />
        </div>
      </div>
    </section>
  )
}
