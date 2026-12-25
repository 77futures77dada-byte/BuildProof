/**
 * Published contractor contact (migration 021): one phone and one e-mail per
 * firm, set by the owner through RPC `set_contractor_contact(p_phone, p_email)`
 * and shown to the client on `/c` as tel:/mailto: links. Read back through the
 * owner preview (POST /api/client-view → `contractor_contact`), because the
 * columns are not granted to the browser.
 */
import { supabase } from './supabaseClient'

export const CONTACT_PHONE_MAX = 40
export const CONTACT_EMAIL_MAX = 254

/** Empty is allowed (removes the phone). Otherwise digits, spaces, + - ( ) and at least 5 digits. */
export function isValidContactPhone(value: string): boolean {
  const v = value.trim()
  if (!v) return true
  return v.length <= CONTACT_PHONE_MAX && /^[+\d\s()-]+$/.test(v) && v.replace(/\D/g, '').length >= 5
}

/** Empty is allowed (removes the e-mail). Same shape as the server check in 021. */
export function isValidContactEmail(value: string): boolean {
  const v = value.trim()
  if (!v) return true
  return v.length <= CONTACT_EMAIL_MAX && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)
}

export type ContactSaveFailure = 'invalid' | 'read_only' | 'forbidden' | 'other'

export function contactSaveFailureOf(err: unknown): ContactSaveFailure {
  const e = (err ?? {}) as { message?: string; details?: string; hint?: string }
  const text = `${e.message ?? ''} ${e.details ?? ''} ${e.hint ?? ''}`
  if (text.includes('invalid_contact')) return 'invalid'
  if (text.includes('company_read_only')) return 'read_only'
  if (text.includes('forbidden')) return 'forbidden'
  return 'other'
}

export class ContactSaveError extends Error {
  readonly failure: ContactSaveFailure
  constructor(failure: ContactSaveFailure) {
    super(`contact_${failure}`)
    this.failure = failure
  }
}

/** Saves both fields at once (the RPC replaces both); empty strings clear a field. */
export async function saveContractorContact(phone: string, email: string): Promise<void> {
  const { error } = await supabase.rpc('set_contractor_contact', { p_phone: phone.trim(), p_email: email.trim() })
  if (error) throw new ContactSaveError(contactSaveFailureOf(error))
}
