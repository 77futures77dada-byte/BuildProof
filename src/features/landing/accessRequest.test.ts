import { sendRequest } from './accessRequest'
import { describe, expect, it } from 'vitest'
import { accessContacts, EMPTY_REQUEST, loadRequest, mailtoHref, requestProblem, requestText, saveRequest } from './accessRequest'

const labels = { name: 'Nimi', company: 'Firma', phone: 'Telefon', email: 'E-post', objects: 'Objekte', objectsOptions: ['1', '2–3', '4–10', 'üle 10'] }

describe('requestProblem', () => {
  it('needs a name and a phone or an e-mail', () => {
    expect(requestProblem(EMPTY_REQUEST)).toBe('required')
    expect(requestProblem({ ...EMPTY_REQUEST, name: 'Mart' })).toBe('required')
    expect(requestProblem({ ...EMPTY_REQUEST, name: 'Mart', phone: '+372 5' })).toBe('required')
    expect(requestProblem({ ...EMPTY_REQUEST, name: 'Mart', phone: '+372 5123 4567' })).toBeNull()
    expect(requestProblem({ ...EMPTY_REQUEST, name: 'Mart', email: 'mart@firma.ee' })).toBeNull()
  })
  it('rejects an e-mail that does not look like one', () => {
    expect(requestProblem({ ...EMPTY_REQUEST, name: 'Mart', email: 'mart@firma' })).toBe('invalidEmail')
    expect(requestProblem({ ...EMPTY_REQUEST, name: 'Mart', phone: '5123 4567', email: 'x' })).toBe('invalidEmail')
  })
})

describe('requestText', () => {
  it('lists only the filled fields, with the chosen object range', () => {
    const r = { ...EMPTY_REQUEST, name: ' Mart Sepp ', company: 'Sepp Ehitus OÜ', phone: '5123 4567', objects: 1 }
    expect(requestText(r, labels)).toBe('Nimi: Mart Sepp\nFirma: Sepp Ehitus OÜ\nTelefon: 5123 4567\nObjekte: 2–3')
  })
})

describe('mailtoHref', () => {
  it('encodes subject and body', () => {
    expect(mailtoHref('info@x.ee', 'A & B', 'Nimi: Mart\nFirma: Ö')).toBe('mailto:info@x.ee?subject=A%20%26%20B&body=Nimi%3A%20Mart%0AFirma%3A%20%C3%96')
  })
})

describe('storage', () => {
  it('keeps the request between visits and survives broken data', () => {
    const mem = new Map<string, string>()
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) } }
    const r = { ...EMPTY_REQUEST, name: 'Mart', phone: '5123 4567', objects: 2, ready: true }
    saveRequest(r, store)
    expect(loadRequest(store)).toEqual(r)
    mem.set('buildproof.accessRequest', '{not json')
    expect(loadRequest(store)).toEqual(EMPTY_REQUEST)
    expect(loadRequest(null)).toEqual(EMPTY_REQUEST)
  })
})

describe('sendRequest', () => {
  const base = { name: 'Mart', company: 'Ehitus OÜ', phone: '+372 5555 5555', email: '', objects: 1, ready: false }
  it('posts the request and reports sent on 201', async () => {
    let body: Record<string, unknown> = {}
    const f = (async (_u: string, init: RequestInit) => { body = JSON.parse(String(init.body)); return new Response('{"ok":true}', { status: 201 }) }) as unknown as typeof fetch
    expect(await sendRequest(base, 'et', f)).toBe('sent')
    expect(body).toMatchObject({ name: 'Mart', company: 'Ehitus OÜ', phone: '+372 5555 5555', objects_bucket: '2-3', locale: 'et' })
    expect(body.email).toBeUndefined()
  })
  it('falls back on any failure', async () => {
    const f429 = (async () => new Response('{"error":"rate_limited"}', { status: 429 })) as unknown as typeof fetch
    const fErr = (async () => { throw new Error('offline') }) as unknown as typeof fetch
    const other = { ...base, name: 'Other' }
    expect(await sendRequest(other, 'ru', f429)).toBe('failed')
    expect(await sendRequest(other, 'ru', fErr)).toBe('failed')
  })
})

describe('access form matches the server limits (Codex review)', () => {
  const ok = { name: 'Mart', company: '', phone: '+372 5555 5555', email: '', objects: null, ready: false }
  it('refuses a phone the API would refuse', () => {
    expect(requestProblem({ ...ok, phone: 'abc12345', email: 'm@ehitus.ee' })).toBe('invalidPhone')
    expect(requestProblem({ ...ok, phone: '+372 (5) 555-55' })).toBeNull()
  })
  it('refuses over-long fields', () => {
    expect(requestProblem({ ...ok, name: 'x'.repeat(81) })).toBe('required')
    expect(requestProblem({ ...ok, email: `${'a'.repeat(250)}@x.ee` })).toBe('invalidEmail')
  })
})

describe('sendRequest timeout and duplicates', () => {
  const r = { name: 'Kalle', company: '', phone: '+372 5000 0000', email: '', objects: 0, ready: false }
  it('gives up after the timeout so the manual ways appear', async () => {
    const hang = ((_u: string, init: RequestInit) => new Promise((_res, rej) => { init.signal?.addEventListener('abort', () => rej(new Error('aborted'))) })) as unknown as typeof fetch
    expect(await sendRequest(r, 'et', hang, 20)).toBe('failed')
  })
  it('does not send the same request twice after a 201', async () => {
    let calls = 0
    const f = (async () => { calls++; return new Response('{}', { status: 201 }) }) as unknown as typeof fetch
    const same = { ...r, name: 'Dup Test' }
    expect(await sendRequest(same, 'et', f)).toBe('sent')
    expect(await sendRequest(same, 'et', f)).toBe('sent')
    expect(calls).toBe(1)
  })
})

describe('accessContacts (round 4)', () => {
  it('offers the real phone and e-mail from src/config/legal.ts as the fallback', () => {
    expect(accessContacts()).toEqual({ phone: '+372 5646 9689', email: '77futures77dada@gmail.com' })
  })
})
