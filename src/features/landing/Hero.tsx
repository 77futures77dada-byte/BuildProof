import type { LandingCopy } from './copy'
import { DemoHouseAnimation } from './DemoHouseAnimation'

/** Screenshots of the demo object, taken from the app on fixtures (docs/screens/landing/capture.mjs). */
const SHOT = {
  desktop: { light: '/landing/voru-overview-desktop-light.webp', dark: '/landing/voru-overview-desktop-dark.webp', w: 1440, h: 900 },
  phone: { light: '/landing/voru-today-phone-light.webp', dark: '/landing/voru-today-phone-dark.webp', w: 780, h: 1688 },
}
const PHONE_MEDIA = '(max-width: 759px)'

/** One theme's screenshot: the phone screen on narrow viewports, the desktop overview otherwise. */
function Shot({ theme, copy }: { theme: 'light' | 'dark'; copy: LandingCopy }) {
  return (
    <picture className={`shot-${theme}`}>
      <source media={PHONE_MEDIA} srcSet={SHOT.phone[theme]} width={SHOT.phone.w} height={SHOT.phone.h} />
      <img
        src={SHOT.desktop[theme]}
        width={SHOT.desktop.w}
        height={SHOT.desktop.h}
        alt={`${copy.hero.demoTag}. ${copy.hero.shotAlt}`}
        // the other theme's picture is display: none and never loads
        loading="lazy"
        decoding="async"
      />
    </picture>
  )
}

export function Hero({ copy }: { copy: LandingCopy }) {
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
            <a className="btn btn-main" href="#start">
              {h.ctaMain}
            </a>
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
              <Shot theme="light" copy={copy} />
              <Shot theme="dark" copy={copy} />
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
