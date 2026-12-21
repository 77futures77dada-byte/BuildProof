import { describe, expect, it } from 'vitest'
import en from '../i18n/locales/en.json'
import et from '../i18n/locales/et.json'
import ru from '../i18n/locales/ru.json'
import { pageTitle, titleKeyFor } from './pageTitle'
import type { PageTitleKey } from './pageTitle'

describe('titleKeyFor', () => {
  it.each([
    ['/', 'landing'],
    ['/en', 'landing'],
    ['/ru/', 'landing'],
    ['/login', 'login'],
    ['/dashboard', 'dashboard'],
    ['/review', 'review'],
    ['/w', 'worker'],
    ['/c', 'client'],
    ['/tingimused', 'terms'],
    ['/privacy', 'privacy'],
    ['/kontakt/', 'contact'],
    ['/project/7f3a', 'overview'],
    ['/project/7f3a/stages', 'stages'],
    ['/project/7f3a/links/', 'links'],
    ['/project/7f3a/nope', 'notFound'],
    ['/whatever', 'notFound'],
  ] as [string, PageTitleKey][])('%s → %s', (path, key) => {
    expect(titleKeyFor(path)).toBe(key)
  })
})

describe('pageTitle', () => {
  it('names the page before the product', () => {
    expect(pageTitle('stages', 'Etapid')).toBe('Etapid · BuildProof')
  })
  it('keeps the landing title whole', () => {
    expect(pageTitle('landing', et.pageTitle.landing)).toBe(et.pageTitle.landing)
  })
  it('has a title in every language for every key', () => {
    const keys = Object.keys(et.pageTitle).sort()
    expect(Object.keys(en.pageTitle).sort()).toEqual(keys)
    expect(Object.keys(ru.pageTitle).sort()).toEqual(keys)
    for (const value of [...Object.values(et.pageTitle), ...Object.values(en.pageTitle), ...Object.values(ru.pageTitle)]) {
      expect(value.trim()).not.toBe('')
    }
  })
})
