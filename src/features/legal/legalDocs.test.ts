import { describe, expect, it } from 'vitest'
import { LEGAL } from '../../config/legal'
import { LEGAL_DOC_IDS, LEGAL_DOCS, LEGAL_UI, splitValues } from './legalDocs'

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
