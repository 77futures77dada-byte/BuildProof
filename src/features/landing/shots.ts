/**
 * Images of the landing (public/landing/). Screenshots of the demo object show
 * app UI, so there is one file per language and theme
 * (docs/screens/landing/capture.mjs): the page asks only for its own language.
 * landingImages.test.ts checks that every file exists for every locale.
 */
import type { Locale } from '../../i18n'

export type ShotTheme = 'light' | 'dark'
export type ShotView = 'desktop' | 'phone'

/** Base names and pixel sizes of the screenshot views. */
export const SHOT_VIEWS: Record<ShotView, { name: string; w: number; h: number }> = {
  desktop: { name: 'voru-overview-desktop', w: 1440, h: 900 },
  // cut on block edges by docs/screens/landing/capture.mjs: object title block → progress block
  phone: { name: 'voru-today-phone', w: 780, h: 854 },
}
export const SHOT_THEMES: readonly ShotTheme[] = ['light', 'dark']
export const SHOT_LOCALES: readonly Locale[] = ['et', 'en', 'ru']
/** A language without its own screenshots gets the Estonian ones. */
export const SHOT_FALLBACK: Locale = 'et'

export function shotSrc(view: ShotView, locale: string, theme: ShotTheme): string {
  const lang = (SHOT_LOCALES as readonly string[]).includes(locale) ? locale : SHOT_FALLBACK
  return `/landing/${SHOT_VIEWS[view].name}-${lang}-${theme}.webp`
}

/** Landing images with no text in them: one file serves every language. */
export const LANGUAGE_NEUTRAL_IMAGES: readonly string[] = [
  '/landing/site-loop-poster.jpg', // drawn site scene, no lettering
]
