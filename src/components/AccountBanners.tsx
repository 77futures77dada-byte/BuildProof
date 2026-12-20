import { useTranslation } from 'react-i18next'
import { useAccount } from '../hooks/useAccount'
import { useAuth } from '../hooks/useAuth'
import { formatGb } from '../lib/account'
import { legalContact } from '../lib/emailGate'
import { trialEnd } from '../lib/trial'
import { PRICING } from '../config/pricing'
import { ContactLines } from './ContactLines'
import { buttonClass, MonoNums, StatusIcon } from './ui'

/**
 * «Только чтение» (persona audit 1.5): the trial is over, nothing new is saved.
 * Shown on every screen where people write (dashboard, project tabs, review).
 * The owner gets «Написать о продолжении» when legal.ts has an e-mail; others
 * are told to ask the owner. DOM hook: `[data-read-only]`.
 */
export function ReadOnlyBanner() {
  const { t } = useTranslation()
  const { profile } = useAuth()
  const { canWrite } = useAccount()
  if (canWrite !== false) return null
  const owner = profile?.role === 'gc'
  const { email, phone } = legalContact()
  return (
    <section data-read-only role="status" className="flex flex-col gap-3 rounded-card border border-warn-border bg-warn-bg p-4 text-fg">
      <p className="m-0 flex items-start gap-2 text-field font-medium">
        <StatusIcon kind="paused" className="mt-0.5" />{t('account.readOnly.title')}
      </p>
      <p className="m-0 text-body">{t(owner ? 'account.readOnly.owner' : 'account.readOnly.team')}</p>
      {owner && email ? (
        <a href={`mailto:${email}`} className={buttonClass({ variant: 'secondary' }, 'self-start')}>{t('tariff.contact')}</a>
      ) : owner && phone ? (
        <p className="m-0 text-body"><MonoNums text={t('account.readOnly.phone', { phone })} /></p>
      ) : null}
    </section>
  )
}

/**
 * Owner's account at a glance (persona audit 2.4): trial days left (or state),
 * active objects of 10, photo space of 50 GB. Only values the server returned;
 * unknown parts are left out. DOM hook: `[data-account-summary]`.
 */
export function AccountSummary({ className = '' }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const { profile } = useAuth()
  const { billing, storage } = useAccount()
  if (profile?.role !== 'gc' || (!billing && !storage)) return null
  // date and time of the end, Estonian time (R1-24): «1 päev» alone read as «a whole day» until the last minute
  const end = billing?.status === 'trial' ? trialEnd(billing.trialEndsAt) : null
  return (
    <section data-account-summary aria-label={t('account.summary.label')} className={`flex flex-col gap-1 rounded-card border border-line p-4 text-fg ${className}`}>
      {billing ? (
        <p className="m-0 text-field font-medium">
          {billing.status === 'trial' ? (billing.daysRemaining > 0 && !end?.today
            ? <MonoNums text={t('account.summary.trialDays', { count: billing.daysRemaining })} />
            : t('account.summary.trialLastDay'))
            : billing.status === 'active' ? t('account.summary.active')
            : t('account.summary.readOnly')}
        </p>
      ) : null}
      {end ? (
        <p data-trial-end className="m-0 text-body"><MonoNums text={t('account.summary.trialEnds', { date: end.date, time: end.time })} /></p>
      ) : null}
      {storage ? (
        <>
          <p className="m-0 text-body"><MonoNums text={t('account.summary.objects', { count: storage.activeProjects, max: storage.maxActiveProjects })} /></p>
          <p className="m-0 text-body">
            <MonoNums text={t('account.summary.storage', { used: formatGb(storage.usedBytes, i18n.language), max: formatGb(storage.maxBytes, i18n.language) })} />
          </p>
        </>
      ) : null}
    </section>
  )
}

/**
 * The last days of the trial (owner, ≤ PRICING.trialReminderDays left; QA 2027-01
 * R1-24, owner decision 3): when it ends, what comes next (an invoice), and that
 * nothing is deleted. DOM hook: `[data-trial-ending]`.
 */
export function TrialEndingBanner() {
  const { t } = useTranslation()
  const { profile } = useAuth()
  const { billing } = useAccount()
  if (profile?.role !== 'gc' || billing?.status !== 'trial' || billing.daysRemaining > PRICING.trialReminderDays) return null
  const end = trialEnd(billing.trialEndsAt)
  return (
    <section data-trial-ending role="status" className="flex flex-col gap-2 rounded-card border border-warn-border bg-warn-bg p-4 text-fg">
      <p className="m-0 text-field font-medium">
        {end ? <MonoNums text={t('account.trialEnding.title', { date: end.date, time: end.time })} /> : t('account.trialEnding.titleNoDate')}
      </p>
      <p className="m-0 text-body"><MonoNums text={t('account.trialEnding.invoice', { price: PRICING.perObjectEur, cap: PRICING.capEur })} /></p>
      <ContactLines label={t('common.supportLabel')} />
    </section>
  )
}
