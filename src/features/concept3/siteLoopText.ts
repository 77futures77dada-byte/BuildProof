import { siteLoopText as original } from '../../components/siteLoopText'
import { examples, featured } from '../concept2/model'
import type { Locale as SiteLoopLang } from '../../i18n'
export type { SiteLoopLang }

const job = examples[0].jobs.find(item => item.id === featured)!
const make = (lang: SiteLoopLang, cardTitle: string, photoAttached: string, ariaLabel: string) => ({
  ...original(lang), cardTitle, photoAttached, ariaLabel, accepted: job.accepted, reported: job.percent,
})
const labels = {
  et: make('et', 'A4 · Aknad', 'Ootab kontrolli', 'Töölised paigaldavad kortermaja neljandal korrusel kolm akent ja pildistavad tulemust. Aruandes on 75%.'),
  ru: make('ru', 'А4 · Окна', 'Ждёт проверки', 'Рабочие ставят три окна на четвёртом этаже и фотографируют результат. В отчёте 75%.'),
  en: make('en', 'A4 · Windows', 'Awaiting review', 'The crew install three windows on the fourth floor and take a photo. Reported progress is 75%.'),
}
export const siteLoopText = (lang: SiteLoopLang) => labels[lang]
export type SiteLoopText = ReturnType<typeof siteLoopText>
