import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { LOCALES, changeLocale, pathLocale } from '../../i18n'
import type { Locale } from '../../i18n'

/** House-with-check mark used in the header logo. */
export function LogoMark() {
  return (
    <i aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 18 18">
        <path d="M2 16V8l7-6 7 6v8" fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M6.2 11l2.2 2.2 4-4.4" fill="none" stroke="var(--inverse-fg)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </i>
  )
}

export function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="var(--ok)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 10l4 4 8-9" />
    </svg>
  )
}

export function CrossIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="var(--bad)" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M5 5l10 10M15 5L5 15" />
    </svg>
  )
}

/** Shape that goes with a state colour, so the state never relies on colour alone. */
export type PillTone = 'ok' | 'warn' | 'bad' | 'neutral'

export function Pill({ tone, children }: { tone: PillTone; children: ReactNode }) {
  return (
    <span className={`pill ${tone === 'ok' ? '' : tone}`}>
      {tone === 'ok' && (
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <circle cx="5" cy="5" r="5" />
        </svg>
      )}
      {tone === 'warn' && (
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <path d="M5 0l5 10H0z" />
        </svg>
      )}
      {tone === 'bad' && (
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <rect width="10" height="10" rx="1" />
        </svg>
      )}
      {children}
    </span>
  )
}

/** Address of the landing in each language: the one its link preview belongs to. */
const LANDING_PATH: Record<Locale, string> = { et: '/', en: '/en', ru: '/ru' }

export function LandingLanguageSwitcher({ locale, label }: { locale: Locale; label: string }) {
  const { pathname, hash } = useLocation()
  const navigate = useNavigate()
  // on the landing the address follows the language, so a copied link opens in it;
  // on other pages (/access) only the language changes
  const onLanding = pathname === '/' || pathLocale(pathname) !== null
  const pick = (l: Locale) => {
    void changeLocale(l)
    if (onLanding && LANDING_PATH[l] !== pathname) navigate(LANDING_PATH[l] + hash, { replace: true, preventScrollReset: true })
  }
  return (
    <div className="lang" role="group" aria-label={label}>
      {LOCALES.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={l === locale} onClick={() => pick(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
