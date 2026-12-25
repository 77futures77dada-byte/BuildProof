import { FOUNDER } from '../../config/founder'
import { legalContact } from '../../lib/emailGate'

/**
 * «Taotle ligipääsu» (QA 2027-01, owner decision 1): sign-up stays closed and
 * pilot firms get accounts by hand. The request goes to POST /api/access-request
 * (Codex C14). If that fails, it stays in this browser and the visitor sends it
 * by e-mail, phone or copied text.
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

export type RequestProblem = 'required' | 'invalidEmail' | 'invalidPhone' | null

/** Same limits as api/access-request.ts, so a request the form accepts is not refused by the server. */
export const LIMITS = { name: 80, company: 120, phone: 40, email: 254 } as const
const PHONE_RE = /^[+\d\s().-]{5,40}$/

/** Name and one way to reach the visitor are needed; a given e-mail must look like one. */
export function requestProblem(r: AccessRequest): RequestProblem {
  const email = r.email.trim()
  const phoneDigits = r.phone.replace(/\D/g, '')
  const phone = r.phone.trim()
  const name = r.name.trim()
  if (!name || (!email && phoneDigits.length < 5)) return 'required'
  if (name.length > LIMITS.name || r.company.trim().length > LIMITS.company) return 'required'
  if (phone && (phone.length > LIMITS.phone || !PHONE_RE.test(phone) || phoneDigits.length < 5)) return 'invalidPhone'
  if (email && (email.length > LIMITS.email || !EMAIL_RE.test(email))) return 'invalidEmail'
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
  // The founder's line may hold both, e.g. «+372 … · name@mail.ee».
  const extras = (FOUNDER?.contact ?? '').split(/[·,;]/).map((s) => s.trim()).filter(Boolean)
  return {
    phone: phone ?? extras.find((s) => !s.includes('@')) ?? null,
    email: email ?? extras.find((s) => s.includes('@')) ?? null,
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

const BUCKETS = ['1', '2-3', '4-10', '10+'] as const

export type SendResult = 'sent' | 'failed'

const SENT_KEY = 'buildproof.accessRequest.sent'
const SENT_TTL_MS = 24 * 60 * 60 * 1000
export const SEND_TIMEOUT_MS = 10_000

function fingerprint(r: AccessRequest): string {
  return [r.name, r.company, r.phone, r.email, String(r.objects)].map((v) => v.trim().toLowerCase()).join('|')
}

/** True when this exact request already reached the server in the last 24 h (no second copy is sent). */
let lastSent: { fp: string; at: number } | null = null // this tab, also when storage is blocked

export function alreadySent(r: AccessRequest, now = Date.now()): boolean {
  const fp = fingerprint(r)
  const fresh = (v: { fp?: string; at?: number } | null) => !!v && v.fp === fp && typeof v.at === 'number' && now - v.at < SENT_TTL_MS
  if (fresh(lastSent)) return true
  try {
    const raw = localStorage.getItem(SENT_KEY)
    return raw ? fresh(JSON.parse(raw) as { fp?: string; at?: number }) : false
  } catch { return false }
}

function rememberSent(r: AccessRequest) {
  lastSent = { fp: fingerprint(r), at: Date.now() }
  try { localStorage.setItem(SENT_KEY, JSON.stringify(lastSent)) } catch { /* private mode */ }
}

/** Sends the request to the server (Codex C14). Any failure or a 10 s timeout leaves the manual ways. */
export async function sendRequest(r: AccessRequest, locale: string, fetchImpl: typeof fetch = fetch, timeoutMs = SEND_TIMEOUT_MS): Promise<SendResult> {
  if (alreadySent(r)) return 'sent'
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null
  try {
    const res = await fetchImpl('/api/access-request', {
      method: 'POST',
      signal: ctrl?.signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: r.name.trim(),
        company: r.company.trim() || undefined,
        phone: r.phone.trim() || undefined,
        email: r.email.trim() || undefined,
        objects_bucket: r.objects === null ? undefined : BUCKETS[r.objects],
        locale: ['et', 'ru', 'en'].includes(locale) ? locale : 'et',
      }),
    })
    if (res.status !== 201) return 'failed'
    rememberSent(r)
    return 'sent'
  } catch {
    return 'failed'
  } finally {
    if (timer) clearTimeout(timer)
  }
}
