import { FOUNDER } from '../../config/founder'
import { legalContact } from '../../lib/emailGate'

/**
 * «Taotle ligipääsu» (QA 2027-01, owner decision 1): sign-up stays closed and
 * pilot firms get accounts by hand. The request is kept in this browser and
 * sent by the visitor (e-mail, phone, copied text) — there is no backend table
 * for requests yet (docs/qa/2027-01/codex-tasks.md C14).
 */

export interface AccessRequest {
  name: string
  company: string
  phone: string
  email: string
  /** Index into copy.access.objectsOptions, or null when not chosen. */
  objects: number | null
  /** The visitor pressed «Koosta taotlus»: show the send options. */
  ready: boolean
}

export const EMPTY_REQUEST: AccessRequest = { name: '', company: '', phone: '', email: '', objects: null, ready: false }

const KEY = 'buildproof.accessRequest'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type RequestProblem = 'required' | 'invalidEmail' | null

/** Name and one way to reach the visitor are needed; a given e-mail must look like one. */
export function requestProblem(r: AccessRequest): RequestProblem {
  const email = r.email.trim()
  const phoneDigits = r.phone.replace(/\D/g, '')
  if (!r.name.trim() || (!email && phoneDigits.length < 5)) return 'required'
  if (email && !EMAIL_RE.test(email)) return 'invalidEmail'
  return null
}

export interface RequestLabels {
  name: string
  company: string
  phone: string
  email: string
  objects: string
  objectsOptions: string[]
}

/** Plain text of the request, one «label: value» line per filled field. */
export function requestText(r: AccessRequest, l: RequestLabels): string {
  const lines: [string, string][] = [
    [l.name, r.name.trim()],
    [l.company, r.company.trim()],
    [l.phone, r.phone.trim()],
    [l.email, r.email.trim()],
    [l.objects, r.objects === null ? '' : (l.objectsOptions[r.objects] ?? '')],
  ]
  return lines.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n')
}

export function mailtoHref(to: string, subject: string, body: string): string {
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

/** Where a request can go: legal.ts contacts first, then the founder's contact line. */
export function accessContacts(): { phone: string | null; email: string | null } {
  const { phone, email } = legalContact()
  const extra = FOUNDER?.contact.trim() ?? ''
  const extraIsEmail = extra.includes('@')
  return {
    phone: phone ?? (extra && !extraIsEmail ? extra : null),
    email: email ?? (extraIsEmail ? extra : null),
  }
}

export function loadRequest(storage: Pick<Storage, 'getItem'> | null = safeStorage()): AccessRequest {
  try {
    const raw = storage?.getItem(KEY)
    if (!raw) return EMPTY_REQUEST
    const v = JSON.parse(raw) as Partial<AccessRequest>
    return {
      name: typeof v.name === 'string' ? v.name : '',
      company: typeof v.company === 'string' ? v.company : '',
      phone: typeof v.phone === 'string' ? v.phone : '',
      email: typeof v.email === 'string' ? v.email : '',
      objects: typeof v.objects === 'number' ? v.objects : null,
      ready: v.ready === true,
    }
  } catch {
    return EMPTY_REQUEST
  }
}

export function saveRequest(r: AccessRequest, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try { storage?.setItem(KEY, JSON.stringify(r)) } catch { /* private mode: the form still works */ }
}

function safeStorage(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}
