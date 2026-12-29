import { WindowMark } from './WindowMark'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from './LanguageSwitcher'
import { ThemeSwitcher } from './ThemeSwitcher'

/**
 * Frame of the sign-in and system screens (03 §3): logo row with the language
 * switch, one column on the phone, a 420 px card centred on the desktop.
 */
export function AuthScreen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="bp-ink public-page flex min-h-svh flex-col bg-page text-fg">
      <header className="border-b border-line flex flex-wrap items-center justify-between gap-3 px-4 py-2">
        <Link
          to="/"
          aria-label={t('auth.backHome')}
          className="inline-flex min-h-12 items-center rounded-control px-1 text-h3 text-fg no-underline focus-visible:outline-3 focus-visible:outline-focus"
        >
          <span className="bp-mark"><WindowMark />BuildProof</span>
        </Link>
        <LanguageSwitcher />
      </header>
      <main className="flex flex-1 flex-col items-center px-4 pt-4 pb-8 lg:justify-center">
        <div className="flex w-full max-w-[460px] bg-surface rounded-card p-4 flex-col gap-5 lg:rounded-card lg:border lg:border-line lg:p-8">
          {children}
        </div>
        {footer ? <div className="mt-6 flex w-full max-w-[420px] flex-col gap-3">{footer}</div> : null}
        {/* the theme is a rare choice: below the form, not in the header row */}
        <div className="mt-6 flex w-full max-w-[420px]"><ThemeSwitcher /></div>
      </main>
    </div>
  )
}
