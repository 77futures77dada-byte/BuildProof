import { describe, expect, it } from 'vitest'
import { isFilled, LEGAL, legalValue } from '../../config/legal'
import { LEGAL_DOC_IDS, LEGAL_DOCS, LEGAL_UI, resolveOptional, splitValues } from './legalDocs'

const texts = (lang: 'et' | 'en') =>
  LEGAL_DOC_IDS.flatMap((id) => {
    const d = LEGAL_DOCS[lang][id]
    return [d.title, d.lead, ...d.sections.flatMap((s) => [s.h, ...(s.p ?? []), ...(s.ul ?? [])])]
  })

describe('legal docs', () => {
  it('splits text into plain parts and LEGAL references', () => {
    expect(splitValues('OÜ {companyName}, kood {registryCode}.')).toEqual(['OÜ ', { key: 'companyName' }, ', kood ', { key: 'registryCode' }, '.'])
    expect(splitValues('{email}')).toEqual([{ key: 'email' }])
  })

  it('refers only to values that exist in src/config/legal.ts, each with a label', () => {
    for (const lang of ['et', 'en'] as const) {
      for (const text of texts(lang)) {
        for (const part of splitValues(text)) {
          if (typeof part === 'string') continue
          expect(Object.keys(LEGAL)).toContain(part.key)
          expect(LEGAL_UI[lang].labels[part.key]).toBeTruthy()
        }
      }
    }
  })

  it('has the same documents and sections in Estonian and English', () => {
    for (const id of LEGAL_DOC_IDS) {
      const et = LEGAL_DOCS.et[id].sections.map((s) => [s.p?.length ?? 0, s.ul?.length ?? 0])
      const en = LEGAL_DOCS.en[id].sections.map((s) => [s.p?.length ?? 0, s.ul?.length ?? 0])
      expect(en).toEqual(et)
    }
  })

  it('names both sub-processors and the supervisory authority', () => {
    for (const lang of ['et', 'en'] as const) {
      const all = texts(lang).join('\n')
      expect(all).toMatch(/Supabase/)
      expect(all).toMatch(/Vercel/)
      expect(all).toMatch(/aki\.ee/)
    }
  })

  it('has no [placeholder] and no Cyrillic in the texts themselves', () => {
    for (const lang of ['et', 'en'] as const) {
      for (const text of texts(lang)) {
        expect(text).not.toMatch(/\[[^\]]*\]/)
        expect(text).not.toMatch(/[\u0400-\u04FF]/)
      }
    }
  })
})

describe('legal values that do not apply (round 4: no legal entity yet)', () => {
  const absent = (key: string) => key === 'registryCode' || key === 'vatNumber'

  it('drops an optional fragment whose value does not apply, keeps the rest', () => {
    expect(resolveOptional('A ({companyName}<?, kood {registryCode}?>, aadress {address}).', absent)).toBe('A ({companyName}, aadress {address}).')
    expect(resolveOptional('<?KMKR {vatNumber}?>', absent)).toBe('')
    expect(resolveOptional('A<?, e-post {email}?>.', absent)).toBe('A, e-post {email}.')
  })

  it('shows no registry code, no VAT number and no [placeholder] for the seller and contacts', () => {
    expect(LEGAL.registryCode).toBeNull()
    expect(LEGAL.vatNumber).toBeNull()
    for (const key of ['founderName', 'phone', 'email', 'companyName', 'address'] as const) {
      expect(isFilled(LEGAL[key])).toBe(true)
    }
    expect(legalValue('companyName', 'et')).toBe('BuildProof — ettevõte asutamisel')
    expect(legalValue('companyName', 'en')).toMatch(/BuildProof/)
    expect(legalValue('companyName', 'ru')).toMatch(/BuildProof/)
  })

  it('never leaves «registrikood»/«KMKR» text behind once its value is null', () => {
    const isNull = (key: string) => LEGAL[key as keyof typeof LEGAL] === null
    for (const lang of ['et', 'en'] as const) {
      for (const text of texts(lang)) {
        const out = resolveOptional(text, isNull)
        expect(out).not.toMatch(/\{registryCode\}|\{vatNumber\}/)
        expect(out).not.toMatch(/registrikood\s*[,).]|KMKR\s*$|registry code\s*[,).]|VAT number\s*$/i)
      }
    }
  })
})
