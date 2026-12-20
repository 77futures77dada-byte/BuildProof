import { describe, expect, it } from 'vitest'
import et from './locales/et.json'
import en from './locales/en.json'

/**
 * Copy rules from QA 2027-01 (R1-29, R1-42). The Estonian UI speaks to the reader as «Teie»
 * in every sentence: owner screens, the worker link /w and the client link /c alike.
 * Short button labels keep the usual imperative («Saada», «Kinnita»), as Estonian UIs do.
 * docs/qa/2027-01/r2/et-review.md lists what a native speaker should still read.
 */
type Tree = { [k: string]: string | Tree }
const flat = (o: Tree, p = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[p + k, v] as [string, string]] : flat(v, `${p}${k}.`)))
const ET = flat(et as Tree)
const EN = flat(en as Tree)

const W = '[\\p{L}]'
const word = (list: string) => new RegExp(`(?<!${W})(${list})(?!${W})`, 'iu')
/** «sina» pronouns. */
const PRONOUN = word('sina|sinu|sinult|sulle|sul|sind|su')
/** 2nd person singular imperatives and present forms that appear in this product's copy. */
const SINGULAR = word(
  [
    'ava', 'eemalda', 'kontrolli', 'kopeeri', 'küsi', 'lisa', 'logi', 'märgi', 'oota', 'pildista', 'proovi',
    'puuduta', 'saada', 'sisesta', 'vajuta', 'vali', 'värskenda', 'kirjuta', 'vaata',
    'avad', 'kopeerisid', 'näed', 'saad', 'võid', 'pead', 'oled', 'soovid', 'unustasid',
  ].join('|'),
)
/** Strings with a sentence in them (not a short button label). */
const isSentence = (s: string) => /[.!?]/.test(s) || s.split(/\s+/).length > 4
/** Text in „…“ quotes names a button; «ei X» is a negative, not an imperative. */
const prose = (s: string) => s.replace(/„[^“]*“/g, '').replace(/\{\{[^}]*\}\}/g, '').replace(/(?<!\p{L})ei \p{L}+/giu, '')
/** Button labels that are long enough to look like a sentence. */
const BUTTONS = new Set(['auth.skipUseCode', 'auth.resendIn', 'report.closeSending'])

describe('copy rules: one way to address the reader', () => {
  it('ET has no «sina» pronouns', () => {
    expect(ET.filter(([, v]) => PRONOUN.test(prose(v)))).toEqual([])
  })
  it('ET sentences use «Teie» verb forms (vajutage, proovige), not «sina» (vajuta, proovi)', () => {
    const bad = ET.filter(([k, v]) => !BUTTONS.has(k) && isSentence(v) && SINGULAR.test(prose(v)))
    expect(bad).toEqual([])
  })
})

describe('copy rules: punctuation and terms', () => {
  it('no Russian «…» quotes in ET or EN (ET uses „…“, EN “…”)', () => {
    expect([...ET, ...EN].filter(([, v]) => /[«»]/.test(v))).toEqual([])
  })
  it('the person who runs the site is «omanik» / «owner», never «juht» / «manager»', () => {
    expect(ET.filter(([, v]) => word('juht|juhi|juhilt|juhile|juhid|juhti').test(v))).toEqual([])
    expect(EN.filter(([, v]) => /\bmanagers?\b/i.test(v))).toEqual([])
  })
  it('EN says «email» and «company» (not «e-mail», «firm»)', () => {
    expect(EN.filter(([, v]) => /\be-mail|\bfirms?\b/i.test(v))).toEqual([])
  })
  it('one state, one word: the client page says «Kontrollitud» like its percent line', () => {
    const get = (rows: [string, string][], k: string) => rows.find(([key]) => key === k)?.[1] ?? ''
    expect(get(ET, 'clientView.confirmed')).toMatch(/^Kontrollitud/)
    expect(get(ET, 'clientView.confirmedOn')).toMatch(/^Kontrollitud/)
    expect(get(ET, 'clientView.confirmedPlain')).toBe('Kontrollitud')
    expect(get(EN, 'clientView.confirmedOn')).toMatch(/^Verified/)
    // the worker's own list and the owner's history name a sent-back report the same way
    expect(get(ET, 'status.returned').startsWith(get(ET, 'workerLink.status.rejected'))).toBe(true)
    expect(get(EN, 'status.returned').startsWith(get(EN, 'workerLink.status.rejected'))).toBe(true)
  })
})
