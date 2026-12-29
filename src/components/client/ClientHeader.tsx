import { useTranslation } from 'react-i18next'
import type { ContractorContact } from '../../lib/linkTransport'
import { LanguageSwitcher } from '../LanguageSwitcher'
import { buttonClass } from '../ui'

/**
 * Top of the client page: the firm in front of its client (name, who is responsible, one tap to call).
 * Only what the API sends (contractor_contact); a part that is not filled in is simply not there.
 */
export function ClientHeader({ contact, loading = false }: { contact: ContractorContact | null | undefined; loading?: boolean }) {
  const { t } = useTranslation()
  const [main, second] = [contact?.company_name, contact?.name].filter((x): x is string => !!x && !!x.trim())
  const known = !!main || !!contact?.phone || !!contact?.email
  return (
    <header className="bg-surface text-fg">
      <div className="mx-auto flex max-w-[880px] flex-col gap-3 px-4 pt-3 pb-5 sm:pt-5">
        <div className="self-end"><LanguageSwitcher touch /></div>
        {loading ? (
          // same height as the filled block, so the page does not jump when the firm arrives
          <div aria-hidden="true" className="flex h-[13.5rem] animate-pulse flex-col gap-3 motion-reduce:animate-none sm:h-32">
            <div className="h-9 w-2/3 rounded-control bg-surface-2" />
            <div className="h-6 w-full rounded-control bg-surface-2" />
          </div>
        ) : known ? (
          <section data-client-contact className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              {main ? (
                <p data-client-contractor className="m-0 text-field [overflow-wrap:anywhere]">
                  <span className="text-h1 font-medium">{main}</span>{second ? <> <span className="inline-block max-w-full text-muted-strong">· {second}</span></> : null}
                </p>
              ) : null}
              <p className="m-0 text-body">{t('clientView.askContractor')}</p>
            </div>
            {contact?.phone || contact?.email ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-3">
                {contact.phone ? (
                  <a data-client-phone href={`tel:${contact.phone.replace(/\s+/g, '')}`} className={buttonClass({ variant: 'primary' }, 'px-4')}>
                    {t('clientView.call', { phone: contact.phone })}
                  </a>
                ) : null}
                {contact.email ? (
                  <a data-client-email href={`mailto:${contact.email}`} className="inline-flex min-h-14 items-center justify-center rounded-control border border-line-strong px-4 text-center text-field text-link no-underline transition-colors duration-100 hover:bg-surface-2 active:bg-surface-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none [overflow-wrap:anywhere]">
                    {contact.email}
                  </a>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </header>
  )
}
