/**
 * Images of the landing (public/landing/). Screenshots of the demo object show
 * app UI, so there is one file per language and theme
 * (docs/screens/landing/capture.mjs): the page asks only for its own language.
 * landingImages.test.ts checks that every file exists for every locale and
 * that its pixel size matches SHOT_VIEWS.
 */
import type { Locale } from '../../i18n'

export type ShotTheme = 'light' | 'dark'

/** Below this width the hero shows the phone screenshot. */
export const PHONE_MEDIA = '(max-width: 759px)'
export type ShotView = 'desktop' | 'list' | 'phone'

/**
 * Base names and pixel sizes of the screenshot views. The capture cuts each
 * shot on a block edge, so the height follows the language (longer names wrap).
 */
export const SHOT_VIEWS: Record<ShotView, { name: string; w: number; h: Record<Locale, number> }> = {
  // project overview at 1440: state card, 3D model, stages; ends under the stages card
  desktop: { name: 'voru-overview-desktop', w: 1440, h: { et: 714, en: 714, ru: 714 } },
  // project list at 1440: «Needs attention», then the active projects
  list: { name: 'voru-list-desktop', w: 1440, h: { et: 860, en: 880, ru: 886 } },
  // phone at 390 × 2: project header, tabs and the state card with the main action
  phone: { name: 'voru-project-phone', w: 780, h: { et: 972, en: 982, ru: 1036 } },
}
export const SHOT_THEMES: readonly ShotTheme[] = ['light', 'dark']
export const SHOT_LOCALES: readonly Locale[] = ['et', 'en', 'ru']
/** A language without its own screenshots gets the Estonian ones. */
export const SHOT_FALLBACK: Locale = 'et'

function shotLocale(locale: string): Locale {
  return ((SHOT_LOCALES as readonly string[]).includes(locale) ? locale : SHOT_FALLBACK) as Locale
}

export function shotSrc(view: ShotView, locale: string, theme: ShotTheme): string {
  return `/landing/${SHOT_VIEWS[view].name}-${shotLocale(locale)}-${theme}.webp`
}

/**
 * The theme the page shows now, by the same rule as landing.css: data-theme on <html>
 * (set before first paint by index.html), else the system preference.
 */
export function activeShotTheme(): ShotTheme {
  if (typeof document === 'undefined') return 'dark'
  const forced = document.documentElement.dataset.theme
  if (forced === 'light' || forced === 'dark') return forced
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Landing addresses: `/`, and `/en`, `/ru` where they exist. */
const LANDING_PATH = /^\/(en|ru)?\/?$/

/**
 * Ask for the hero screenshot (this language, theme and width) as soon as the entry script runs,
 * at high priority, so it downloads while the landing's code still loads (QA R1-37: LCP).
 * The <img> in Hero.tsx then finds it ready. No-op on other pages.
 */
export function preloadHeroShot(pathname: string, locale: string): void {
  if (!LANDING_PATH.test(pathname) || typeof document === 'undefined') return
  const phone = typeof window.matchMedia === 'function' && window.matchMedia(PHONE_MEDIA).matches
  const link = document.createElement('link')
  link.rel = 'preload'
  link.as = 'image'
  link.href = shotSrc(phone ? 'phone' : 'desktop', locale, activeShotTheme())
  link.setAttribute('fetchpriority', 'high')
  document.head.appendChild(link)
}

/** Pixel size of a view's file in this language, for the width/height attributes. */
export function shotSize(view: ShotView, locale: string): { width: number; height: number } {
  const v = SHOT_VIEWS[view]
  return { width: v.w, height: v.h[shotLocale(locale)] }
}

/** Landing images with no text in them: one file serves every language. */
export const LANGUAGE_NEUTRAL_IMAGES: readonly string[] = [
  '/landing/site-loop-poster.jpg', // drawn site scene, no lettering
]
