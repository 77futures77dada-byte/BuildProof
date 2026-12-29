/**
 * Copy shown inside the SiteLoop hero animation, per language.
 *
 * Kept next to the scene rather than in src/i18n/locales: the copy is drawn
 * into SVG by siteLoopScene.ts. Callers pass the UI language to
 * `<SiteLoop lang>`.
 */

export type SiteLoopLang = 'en' | 'ru' | 'et'

export interface SiteLoopText {
  accepted: number
  reported: number
  /** Accessible description of the whole scene. */
  ariaLabel: string
  /** Label on the window crate. */
  crate: string
  /** Stage strip caption above the seven colour bars. */
  stage: string
  /** Report card title — the stage being reported. */
  cardTitle: string
  photoAttached: string
  /** Example author name on the report card. */
  author: string
  /** Marks the card as illustrative, not real project data. */
  exampleData: string
  overall: string
  /** Foreman's speech bubbles. */
  hurry: string
  almost: string
  /** Playback button and scrubber (the scrubber is hidden on narrow screens). */
  pause: string
  play: string
  timeLabel: string
}

const en: SiteLoopText = {
  accepted: 40, reported: 75,
  ariaLabel: 'Workers install windows and take a photo. Reported progress is 75%.',
  crate: 'WINDOWS',
  stage: 'STAGE 4 OF 7  ·  WINDOWS',
  cardTitle: 'Windows',
  photoAttached: 'Awaiting review',
  author: 'Jaan',
  exampleData: 'EXAMPLE',
  overall: 'Overall readiness',
  hurry: 'Next window',
  almost: 'Almost done',
  pause: 'Pause',
  play: 'Play',
  timeLabel: 'Animation time',
}

export const SITE_LOOP_TEXT: Record<SiteLoopLang, SiteLoopText> = {
  en,
  ru: {
    accepted: 40, reported: 75,
    ariaLabel: 'Рабочие ставят окна и фотографируют результат. В отчёте 75%.',
    crate: 'ОКНА',
    stage: 'ЭТАП 4 ИЗ 7  ·  ОКНА',
    cardTitle: 'Окна',
    photoAttached: 'Ждёт проверки',
    author: 'Яан',
    exampleData: 'ПРИМЕР',
    overall: 'Общая готовность',
    hurry: 'Следующее окно',
    almost: 'Почти готово',
    pause: 'Пауза',
    play: 'Пуск',
    timeLabel: 'Время анимации',
  },
  et: {
    accepted: 40, reported: 75,
    ariaLabel: 'Töölised paigaldavad aknaid ja pildistavad tulemust. Aruandes on 75%.',
    crate: 'AKNAD',
    stage: 'ETAPP 4 / 7  ·  AKNAD',
    cardTitle: 'Aknad',
    photoAttached: 'Ootab kontrolli',
    author: 'Jaan',
    exampleData: 'NÄIDE',
    overall: 'Üldine valmidus',
    hurry: 'Järgmine aken',
    almost: 'Peaaegu valmis',
    pause: 'Paus',
    play: 'Mängi',
    timeLabel: 'Animatsiooni aeg',
  },
}

export const siteLoopText = (lang: SiteLoopLang): SiteLoopText => SITE_LOOP_TEXT[lang]
