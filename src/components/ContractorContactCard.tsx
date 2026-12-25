import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { WriteLockNote } from './AccountBanners'
import { Button, TextField, useOnline } from './ui'
import { useWriteLock } from '../hooks/useWriteLock'
import { ownerClientView } from '../lib/linksApi'
import {
  CONTACT_EMAIL_MAX, CONTACT_PHONE_MAX, ContactSaveError, isValidContactEmail, isValidContactPhone, saveContractorContact,
} from '../lib/contractorContact'

type Load = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; phone: string; email: string }
type Save = { state: 'idle' } | { state: 'saving' } | { state: 'saved' } | { state: 'failed'; key: string }

const FAILURE_KEY = { invalid: 'settings.contact.invalid', read_only: 'account.error.company_read_only', forbidden: 'common.unexpectedError', other: 'common.unexpectedError' } as const

/**
 * «Контакт для заказчика» in the project's Settings tab (round 4): the firm's
 * published phone and e-mail, shown on `/c` as tel:/mailto: links. One contact
 * per firm, so only the firm's read-only state locks it (not the object's).
 * DOM hook: `[data-contractor-contact]`.
 */
export function ContractorContactCard({ projectId }: { projectId: string }) {
  const { t } = useTranslation()
  const online = useOnline()
  const lock = useWriteLock()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [touched, setTouched] = useState(false)
  const [save, setSave] = useState<Save>({ state: 'idle' })
  const alive = useRef(true)
  useEffect(() => () => { alive.current = false }, [])

  const fetchContact = useCallback(async () => {
    setLoad({ state: 'loading' })
    try {
      const view = await ownerClientView(projectId)
      const c = view.contractor_contact
      const next = { phone: c?.phone ?? '', email: c?.email ?? '' }
      if (!alive.current) return
      setPhone(next.phone)
      setEmail(next.email)
      setLoad({ state: 'ready', ...next })
    } catch {
      if (alive.current) setLoad({ state: 'failed' })
    }
  }, [projectId])
  useEffect(() => { void fetchContact() }, [fetchContact])

  const phoneOk = isValidContactPhone(phone)
  const emailOk = isValidContactEmail(email)
  const changed = load.state === 'ready' && (phone.trim() !== load.phone || email.trim() !== load.email)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (!phoneOk || !emailOk || !changed || lock) return
    setSave({ state: 'saving' })
    try {
      await saveContractorContact(phone, email)
      if (!alive.current) return
      setPhone(phone.trim())
      setEmail(email.trim())
      setLoad({ state: 'ready', phone: phone.trim(), email: email.trim() })
      setTouched(false)
      setSave({ state: 'saved' })
    } catch (err) {
      if (!alive.current) return
      setSave({ state: 'failed', key: FAILURE_KEY[err instanceof ContactSaveError ? err.failure : 'other'] })
    }
  }

  const disabled = !!lock || save.state === 'saving'
  return (
    <section data-contractor-contact className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <h2 className="m-0 text-h2 font-medium text-fg">{t('settings.contact.title')}</h2>
      <p className="m-0 text-body text-fg">{t('settings.contact.hint')}</p>
      {load.state === 'loading' ? (
        <p className="m-0 text-body text-fg" role="status">{t('settings.contact.loading')}</p>
      ) : load.state === 'failed' ? (
        <div className="flex flex-col items-start gap-2" data-contractor-contact-failed>
          <p className="m-0 text-body font-medium text-fg" role="alert">{t('settings.contact.loadFailed')}</p>
          <Button variant="secondary" onClick={() => void fetchContact()}>{t('common.retry')}</Button>
        </div>
      ) : (
        <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-3">
          <WriteLockNote lock={lock} />
          {!load.phone && !load.email ? <p data-contractor-contact-empty className="m-0 text-body text-fg">{t('settings.contact.empty')}</p> : null}
          <TextField
            label={t('settings.contact.phone')}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            name="contractor-phone"
            maxLength={CONTACT_PHONE_MAX}
            value={phone}
            disabled={disabled}
            onChange={(e) => { setPhone(e.target.value); setSave({ state: 'idle' }) }}
            error={touched && !phoneOk ? t('settings.contact.phoneInvalid') : undefined}
          />
          <TextField
            label={t('settings.contact.email')}
            type="email"
            autoComplete="email"
            name="contractor-email"
            maxLength={CONTACT_EMAIL_MAX}
            value={email}
            disabled={disabled}
            onChange={(e) => { setEmail(e.target.value); setSave({ state: 'idle' }) }}
            error={touched && !emailOk ? t('settings.contact.emailInvalid') : undefined}
          />
          {save.state === 'saved' ? <p role="status" data-contractor-contact-saved className="m-0 text-body font-medium text-fg">{t('settings.contact.saved')}</p> : null}
          {save.state === 'failed' ? <p role="alert" className="m-0 text-body font-medium text-fg">{t(save.key)}</p> : null}
          <div>
            <Button type="submit" variant="primary" loading={save.state === 'saving'} disabled={disabled || !online || !changed}>{t('common.save')}</Button>
          </div>
        </form>
      )}
    </section>
  )
}
