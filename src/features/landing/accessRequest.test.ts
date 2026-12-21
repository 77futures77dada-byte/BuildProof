import { describe, expect, it } from 'vitest'
import { EMPTY_REQUEST, loadRequest, mailtoHref, requestProblem, requestText, saveRequest } from './accessRequest'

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
