import { WindowMark } from './WindowMark'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../hooks/useAuth'
import { LanguageSwitcher } from './LanguageSwitcher'
import { SettingsMenu } from './SettingsMenu'
import { ThemeSwitcher } from './ThemeSwitcher'
import { Button, Sheet, buttonClass } from './ui'
import { useSignOutGuard } from './report/SignOutDraftsConfirm'

/**
 * Top bar (03 §2.1 `shell-app`, §2.2 `shell-project`): logo = «К объектам»
 * (≥ 48 px), «Тариф» only for gc, language, «Выйти». Name and role from 1024 px.
 * The theme is chosen under «Настройки» (SettingsMenu), not in the row itself.
 * Below 1024 px one row: the logo and «Menüü» (PhoneMenu), as on the project pages. With a large
 * system font the two-row bar took up to 45 % of the screen (QA R1-39, 08-2).
 */
export function AppHeader({ logoTo = '/dashboard', compactPhone = false, children }: {
  logoTo?: string
  /** Below 1024 px the app row is hidden: the page puts its own back link and `PhoneMenu` in `children` (project pages). */
  compactPhone?: boolean
  children?: ReactNode
}) {
  const { profile, user, signOut } = useAuth()
  const { t } = useTranslation()
  const guard = useSignOutGuard(user?.id, signOut)
  // sticky only from 1024 px: on a phone the header (logo, switches, project
  // title, tabs) is ~250 px and would cover half of a 553 px screen
  return (
    <header className="top-0 z-[var(--z-header)] border-b border-line bg-page lg:sticky">
      {compactPhone ? null : (
        <div data-app-phone-row="" className="mx-auto flex max-w-[1120px] items-center justify-between gap-3 px-4 py-2 lg:hidden">
          <Link
            to={logoTo}
            className="inline-flex min-h-12 min-w-0 items-center rounded-control text-h3 font-medium text-fg no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <span className="bp-mark"><WindowMark />BuildProof</span>
            <span className="sr-only"> · {t('tariff.toProjects')}</span>
          </Link>
          <PhoneMenu />
        </div>
      )}
      <div className="mx-auto flex max-w-[1120px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 max-lg:hidden lg:py-1">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            to={logoTo}
            className="inline-flex min-h-12 items-center rounded-control text-h3 pointer-fine:min-h-10 font-medium text-fg no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <span className="bp-mark"><WindowMark />BuildProof</span>
            <span className="sr-only"> · {t('tariff.toProjects')}</span>
          </Link>
          {profile ? (
            <span className="hidden text-body text-muted-strong lg:inline">
              {profile.full_name ?? user?.email} · {t(`roles.${profile.role}`)}
            </span>
          ) : null}
        </div>
        {/* phone: row 1 = logo · Тариф · Выйти, row 2 = Настройки + language; desktop: one row.
            No CSS order: DOM order = visual order = Tab order at every width. */}
        <div className="ml-auto flex items-center gap-2">
          {profile?.role === 'gc' ? (
            // NavLink marks «Тариф» with aria-current="page" on /tariff itself.
            <NavLink to="/tariff" className={buttonClass({ variant: 'ghost', size: 'md' }, 'px-3 aria-[current=page]:underline')}>
              {t('tariff.link')}
            </NavLink>
          ) : null}
          <Button variant="ghost" size="md" className="px-3" onClick={guard.request}>
            {t('common.signOut')}
          </Button>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
          <SettingsMenu />
          <LanguageSwitcher />
        </div>
      </div>
      {children}
      {guard.dialog}
    </header>
  )
}

/**
 * Phone menu of the project pages (review 2026-12: the project header ≤ 220 px on 390 × 844):
 * the page's own actions first (review queue, object status), then what the app row holds on
 * a desktop — price, theme, language, sign out. One 48 px button, everything in a sheet.
 */
export function PhoneMenu({ actions }: { actions?: ReactNode }) {
  const { profile, user, signOut } = useAuth()
  const { t } = useTranslation()
  const guard = useSignOutGuard(user?.id, signOut)
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" size="md" className="shrink-0 px-3" aria-haspopup="dialog" data-phone-menu="" onClick={() => setOpen(true)}>
        {t('nav.menu')}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('nav.menu')} name="phone-menu" history>
        <div className="flex flex-col gap-4" onClick={(e) => { if ((e.target as HTMLElement).closest('a, [data-close-menu]')) setOpen(false) }}>
          {actions ? <div className="flex flex-col gap-3">{actions}</div> : null}
          {profile?.role === 'gc' ? (
            <NavLink to="/tariff" className={buttonClass({ variant: 'secondary', block: true })}>{t('tariff.link')}</NavLink>
          ) : null}
          <div className="flex flex-col gap-2">
            <p className="m-0 text-body font-medium">{t('theme.label')}</p>
            <ThemeSwitcher />
          </div>
          <LanguageSwitcher touch />
          <Button variant="ghost" block onClick={() => { setOpen(false); guard.request() }}>{t('common.signOut')}</Button>
        </div>
      </Sheet>
      {guard.dialog}
    </>
  )
}
