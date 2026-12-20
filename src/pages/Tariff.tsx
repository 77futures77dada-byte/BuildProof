import { Link, Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AppHeader } from '../components/AppHeader'
import { AppLoading } from '../components/AppLoading'
import { buttonClass, cx, MonoNums, NetBar } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { founderName, legalContact } from '../lib/emailGate'
import { PRICING, priceTable, proratedPriceEur } from '../config/pricing'
import { AccountSummary, ReadOnlyBanner, TrialEndingBanner } from '../components/AccountBanners'

/**
 * 03 §4.6 «Тариф» (gc only): only the owner's decisions — price, the table with
 * the cap row, the trial, «оплаты в приложении нет». The billing-days rule
 * waits for K19; `tariff.included` / `tariff.invoice` are not shown. Main
 * action «Написать о продолжении» only when legal.ts has an e-mail; «К
 * объектам» is always there. Without a contact the cap row does not promise
 * «по договорённости».
 */
/** 29.97 → «29,97» (ru/et) or «29.97» (en). */
function eur(value: number, lang: string): string {
  return new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

export function Tariff() {
  const { t, i18n } = useTranslation()
  const { profile } = useAuth()
  const p = PRICING
  const { email } = legalContact()

  if (!profile) return <AppLoading />
  if (profile.role !== 'gc') return <Navigate to="/dashboard" replace />

  return (
    <div className="min-h-svh bg-page text-fg">
      <AppHeader />

      <main className="mx-auto flex max-w-[1120px] flex-col gap-6 px-4 py-6 lg:grid lg:grid-cols-[560px_1fr] lg:items-start lg:gap-10">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <NetBar />
          <h1 className="m-0 text-h1 text-fg">{t('tariff.title')}</h1>
          <p className="m-0 text-field text-fg">{t('tariff.lead', { price: p.perObjectEur })}</p>
          <ReadOnlyBanner />
          <TrialEndingBanner />
          <AccountSummary />
        </div>

        <table className="w-full border-separate border-spacing-0 text-left text-body">
          <thead>
            <tr>
              <th scope="col" className="border-b border-line px-3 py-3 font-medium">{t('tariff.colObjects')}</th>
              <th scope="col" className="border-b border-line px-3 py-3 text-right font-medium">{t('tariff.colPrice')}</th>
            </tr>
          </thead>
          <tbody>
            {priceTable().map((row) => (
              <tr key={row.objects}>
                <td className={cx('px-3 py-3 align-top', row.capped ? 'rounded-l-control border-y border-l border-fg' : 'border-b border-line')}>
                  {row.capped ? t(email ? 'tariff.capRow' : 'tariff.capRowNoContact', { from: row.objects, max: p.capMaxObjects }) : <MonoNums text={t('tariff.objects', { count: row.objects })} />}
                </td>
                <td className={cx('px-3 py-3 text-right align-top whitespace-nowrap', row.capped ? 'rounded-r-control border-y border-r border-fg' : 'border-b border-line')}>
                  <span className="num text-h3">{row.eur} €</span>
                  {row.capped ? <span className="block font-medium">{t('tariff.capNote', { eur: p.capEur })}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex flex-col gap-4">
          <p className="m-0 text-body text-fg">{t('tariff.trial', { count: p.trialDays })}</p>
          {/* the server bills per calendar day (docs/contracts/billing.md): say so, with a 31-day month (persona audit 2.2) */}
          <div data-tariff-days className="flex flex-col gap-2">
            <p className="m-0 text-body text-fg">{t('tariff.dayRule', { price: p.perObjectEur, divisor: p.daysPerMonth, cap: p.capEur })}</p>
            <p className="m-0 text-body text-fg">
              <MonoNums text={t('tariff.dayExample', {
                price: p.perObjectEur, divisor: p.daysPerMonth, days: 31,
                eur: eur(proratedPriceEur(31), i18n.language),
              })} />
            </p>
            <p className="m-0 text-body text-fg">{t('tariff.dayNote')}</p>
          </div>
          {/* owner decision 3: a monthly invoice, paid by bank transfer; no payment in the app */}
          <p data-tariff-invoice className="m-0 rounded-card bg-surface p-4 text-body text-fg">
            <MonoNums text={t('tariff.invoiceAfterTrial', { price: p.perObjectEur, cap: p.capEur })} />
          </p>
          {founderName() ? <p className="m-0 text-body text-fg">{t('auth.madeBy', { name: founderName() })}</p> : null}
          {email ? (
            <a href={`mailto:${email}`} data-main="" className={buttonClass({ variant: 'primary', block: true })}>
              {t('tariff.contact')}
            </a>
          ) : null}
          <Link to="/dashboard" className={buttonClass({ variant: 'secondary', block: true })}>
            {t('tariff.toProjects')}
          </Link>
        </div>
      </main>
    </div>
  )
}
