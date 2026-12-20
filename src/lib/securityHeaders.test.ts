// QA 2027-01 R1-27: vercel.json sends the security headers; the CSP must allow the inline
// scripts of index.html by hash, so changing one of them without a new hash fails here, not on prod.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const root = new URL('../../', import.meta.url)
const vercel = JSON.parse(readFileSync(new URL('vercel.json', root), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[]
}
const indexHtml = readFileSync(new URL('index.html', root), 'utf8')

function headersFor(path: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const rule of vercel.headers) {
    if (new RegExp(`^${rule.source}$`).test(path)) for (const h of rule.headers) out[h.key.toLowerCase()] = h.value
  }
  return out
}

describe('security headers (vercel.json)', () => {
  it('allows every inline script of index.html by its sha256 hash and nothing inline besides', () => {
    const csp = headersFor('/')['content-security-policy']
    const scriptSrc = csp.match(/script-src[^;]*/)?.[0] ?? ''
    const scripts = [...indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    expect(scripts.length).toBeGreaterThan(0)
    for (const s of scripts) expect(scriptSrc).toContain(`'sha256-${createHash('sha256').update(s).digest('base64')}'`)
    expect(scriptSrc).not.toMatch(/unsafe-(inline|eval)/)
  })

  it('forbids framing and sniffing on every path', () => {
    for (const path of ['/', '/w', '/c', '/project/p1/stages', '/assets/a.js']) {
      const h = headersFor(path)
      expect(h['content-security-policy']).toMatch(/frame-ancestors 'none'/)
      expect(h['x-frame-options']).toBe('DENY')
      expect(h['x-content-type-options']).toBe('nosniff')
    }
  })

  it('sends no referrer from the worker and client link pages', () => {
    expect(headersFor('/w')['referrer-policy']).toBe('no-referrer')
    expect(headersFor('/c')['referrer-policy']).toBe('no-referrer')
    expect(headersFor('/')['referrer-policy']).toBe('strict-origin-when-cross-origin')
  })

  it('uses header sources that are plain regular expressions (no :params), as this test reads them', () => {
    for (const rule of vercel.headers) expect(rule.source).not.toMatch(/:/)
  })
})
