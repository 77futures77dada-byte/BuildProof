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
  // project overview at 1440: state card, 3D model, stages; ends under the building
  desktop: { name: 'voru-overview-desktop', w: 1440, h: { et: 1281, en: 1281, ru: 1281 } },
  // project list at 1440: «Needs attention», then the active projects
  list: { name: 'voru-list-desktop', w: 1440, h: { et: 927, en: 947, ru: 927 } },
  // phone at 390 × 1.25: project header, tabs and the state card with the main action
  phone: { name: 'voru-project-phone', w: 488, h: { et: 930, en: 940, ru: 970 } },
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

/** Pixel size of a view's file in this language, for the width/height attributes. */
export function shotSize(view: ShotView, locale: string): { width: number; height: number } {
  const v = SHOT_VIEWS[view]
  return { width: v.w, height: v.h[shotLocale(locale)] }
}

/** Landing images with no text in them: one file serves every language. */
export const LANGUAGE_NEUTRAL_IMAGES: readonly string[] = [
  '/landing/site-loop-poster.jpg', // drawn site scene, no lettering
]
