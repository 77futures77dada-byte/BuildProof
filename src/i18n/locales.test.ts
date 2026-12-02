import { describe, expect, it } from 'vitest'
import ru from './locales/ru.json'
import et from './locales/et.json'
import en from './locales/en.json'

type Tree = { [k: string]: string | Tree }
const flat = (o: Tree, p = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[p + k, v] as [string, string]] : flat(v, `${p}${k}.`)))
const PLURAL = /_(zero|one|two|few|many|other)$/
const base = (k: string) => k.replace(PLURAL, '')
const LOCALES = { ru: flat(ru as Tree), et: flat(et as Tree), en: flat(en as Tree) }
/** Plural forms each language needs (CLDR): Russian one/few/many/other, Estonian and English one/other. */
const NEEDED = { ru: ['one', 'few', 'many', 'other'], et: ['one', 'other'], en: ['one', 'other'] } as const

describe('locales: one language per screen', () => {
  it('every key exists in all three languages (plural forms aside)', () => {
    const keys = Object.fromEntries(Object.entries(LOCALES).map(([l, rows]) => [l, new Set(rows.map(([k]) => base(k)))]))
    for (const [a, setA] of Object.entries(keys)) {
      for (const [b, setB] of Object.entries(keys)) {
        if (a !== b) expect([...setA].filter((k) => !setB.has(k)), `${a} keys missing in ${b}`).toEqual([])
      }
    }
  })
  it('plural keys have every form the language needs', () => {
    for (const [lang, rows] of Object.entries(LOCALES) as [keyof typeof NEEDED, [string, string][]][]) {
      const groups = new Map<string, Set<string>>()
      for (const [k] of rows) {
        const m = k.match(PLURAL)
        if (m) groups.set(base(k), (groups.get(base(k)) ?? new Set()).add(m[1]))
      }
      for (const [k, forms] of groups) {
        expect(NEEDED[lang].filter((f) => !forms.has(f)), `${lang} ${k}`).toEqual([])
      }
    }
  })
  it('ET and EN strings have no Cyrillic (only Russian names itself in the language switcher)', () => {
    for (const lang of ['et', 'en'] as const) {
      const bad = LOCALES[lang].filter(([k, v]) => k !== 'language.ru' && /\p{Script=Cyrillic}/u.test(v))
      expect(bad, lang).toEqual([])
    }
  })
})
