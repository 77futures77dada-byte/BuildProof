import type { ReactNode } from 'react'
import type { DeadLinkReason } from '../../lib/linkSession'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '../LanguageSwitcher'
import { EmptyState, StatusIcon, cx } from '../ui'

/** Frame of the public link pages (/w, /c): title block, language, content. No sign-in, no app navigation. */
/**
 * `reserveSubtitle`: keep the subtitle row while the page loads, so the header does not grow
 * when the object and worker names arrive (QA R1-37: CLS 0.226 on /w on 4G).
 * `reserveTitle`: on a phone the language switcher gets its own row and the title, now full width,
 * reserves two lines (text is never cut: a longer name still grows), so an object name arriving on
 * 360 px does not push the page down (R3-12: CLS 0.442; next to the switcher the title had 150 px).
 */
export function LinkPageShell({ title, subtitle, reserveSubtitle = false, reserveTitle = false, children }: { title: ReactNode; subtitle?: ReactNode; reserveSubtitle?: boolean; reserveTitle?: boolean; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-page text-fg">
      <header className="border-b border-line">
        <div className={cx('mx-auto flex max-w-[720px] items-start justify-between gap-3 px-4 py-3', reserveTitle && 'max-sm:flex-col-reverse max-sm:items-stretch max-sm:gap-2')}>
          <div className="flex min-w-0 flex-col gap-1">
            <h1 data-link-title className={cx('m-0 text-h2 font-medium [overflow-wrap:anywhere]', reserveTitle && 'max-sm:min-h-[2lh]')}>{title}</h1>
            {subtitle ? <p className="m-0 text-body font-medium [overflow-wrap:anywhere]">{subtitle}</p>
              : reserveSubtitle ? <p aria-hidden="true" data-subtitle-reserved className="m-0 text-body font-medium">{'\u00a0'}</p>
              : null}
          </div>
          <LanguageSwitcher className={cx('shrink-0', reserveTitle && 'max-sm:self-end')} touch />
        </div>
      </header>
      <main className="mx-auto flex max-w-[720px] flex-col gap-6 px-4 py-6">{children}</main>
    </div>
  )
}

/**
 * No token on this device, or the API says the link no longer works.
 * `audience="client"`: the client is the owner of the house, so the texts say
 * «подрядчик» where the worker's say «владелец объекта» (persona audit 4.2).
 */
export function LinkProblem({ kind, audience = 'worker', reason, hasPhotos = false }: {
  kind: 'missing' | 'invalid'
  audience?: 'worker' | 'client'
  /** Worker page: why the link stopped working; shown with one large «ask for a new link» hint. */
  reason?: DeadLinkReason
  /** Worker page: photos wait on this phone, so the hint says they will go out with the new link. */
  hasPhotos?: boolean
}) {
  const { t } = useTranslation()
  const ns = audience === 'client' ? 'clientView' : 'linkPage'
  if (kind === 'invalid' && audience === 'worker' && reason) {
    return (
      // One message, one thing to do: what happened, then whom to ask (review 2026-12).
      <div role="alert" data-link-invalid={reason} className="flex flex-col gap-3 rounded-card border border-warn-border bg-warn-bg p-4 text-fg">
        <h2 className="m-0 flex items-start gap-2 text-h3 font-medium">
          <StatusIcon kind="error" className="mt-0.5" />{t('linkPage.dead.title')}
        </h2>
        <p className="m-0 text-field">{t(`linkPage.dead.${reason}`)}</p>
        <p data-link-invalid-hint className="m-0 text-h3 font-medium">{t(hasPhotos ? 'linkPage.dead.hintPhotos' : 'linkPage.dead.hint')}</p>
      </div>
    )
  }
  return kind === 'missing' ? (
    <EmptyState icon="error" title={t('linkPage.noLink.title')} text={t(`${ns}.noLink.text`)} who={t(`${ns}.noLink.who`)} />
  ) : (
    <p role="alert" data-link-invalid className="m-0 flex items-start gap-2 rounded-card border border-line bg-surface p-4 text-field font-medium text-fg">
      <StatusIcon kind="error" className="mt-0.5" />{t(audience === 'client' ? 'clientView.invalidLink' : 'linkPage.error.invalidLink')}
    </p>
  )
}
