import { describe, expect, it } from 'vitest'
import { draftOwnerFor, forgetLinkToken, hashWithoutToken, LINK_OWNER_PREFIX, rememberLinkProject, resolveLinkSession, storedLinks, switchLink, tokenFromHash } from './linkSession'

const TOKEN = 'A'.repeat(43)
const OTHER = 'b_-'.repeat(15)

function mem() {
  const m = new Map<string, string>()
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } }
}

describe('token from the fragment', () => {
  it('reads #t= and rejects short or odd tokens', () => {
    expect(tokenFromHash(`#t=${TOKEN}`)).toBe(TOKEN)
    expect(tokenFromHash(`#x=1&t=${TOKEN}`)).toBe(TOKEN)
    expect(tokenFromHash('#t=short')).toBeNull()
    expect(tokenFromHash(`#t=${TOKEN}!`)).toBeNull()
    expect(tokenFromHash('')).toBeNull()
  })
  it('strips only t from the hash', () => {
    expect(hashWithoutToken(`#t=${TOKEN}`)).toBe('')
    expect(hashWithoutToken(`#x=1&t=${TOKEN}`)).toBe('#x=1')
  })
})

describe('resolveLinkSession', () => {
  it('stores a new token and reuses it without the fragment (bookmark, next day)', () => {
    const s = mem()
    const first = resolveLinkSession('worker', `#t=${TOKEN}`, s)
    expect(first?.token).toBe(TOKEN)
    expect(resolveLinkSession('worker', '', s)).toEqual(first)
    expect(resolveLinkSession('worker', `#t=${TOKEN}`, s)).toEqual(first)
  })
  it('a second link is kept next to the first, each with its own local id', () => {
    const s = mem()
    const a = resolveLinkSession('worker', `#t=${TOKEN}`, s, 1)!
    expect(a.localId.startsWith(LINK_OWNER_PREFIX)).toBe(true)
    const b = resolveLinkSession('worker', `#t=${OTHER}`, s, 2)!
    expect(b.token).toBe(OTHER)
    expect(b.localId).not.toBe(a.localId)
    // bookmark opens the last one; the first is still there and can be switched to
    expect(resolveLinkSession('worker', '', s, 3)).toEqual(b)
    expect(switchLink('worker', a.localId, s, 4)).toEqual(a)
    expect(resolveLinkSession('worker', '', s, 5)).toEqual(a)
    expect(resolveLinkSession('worker', `#t=${OTHER}`, s, 6)).toEqual(b)
  })
  it('forget drops one token only; its local id and object stay', () => {
    const s = mem()
    const a = resolveLinkSession('worker', `#t=${TOKEN}`, s, 1)!
    rememberLinkProject('worker', a.localId, 'p1', 'Дом', 'Март', s)
    const b = resolveLinkSession('worker', `#t=${OTHER}`, s, 2)!
    forgetLinkToken('worker', b.localId, s)
    expect(s.m.get('bp-link-worker')).not.toContain(OTHER)
    expect(resolveLinkSession('worker', '', s, 3)).toEqual(a)
    forgetLinkToken('worker', a.localId, s)
    expect(resolveLinkSession('worker', '', s, 4)).toBeNull()
    expect(storedLinks('worker', s).find((l) => l.localId === a.localId)?.projectId).toBe('p1')
  })
  it('reads the old one-link format', () => {
    const s = mem()
    s.setItem('bp-link-worker', JSON.stringify({ token: TOKEN, localId: 'link:old' }))
    expect(resolveLinkSession('worker', '', s)).toEqual({ token: TOKEN, localId: 'link:old' })
    expect(resolveLinkSession('worker', `#t=${OTHER}`, s)?.localId).not.toBe('link:old')
  })
  it('worker and client links are kept apart; nothing stored → null', () => {
    const s = mem()
    resolveLinkSession('worker', `#t=${TOKEN}`, s)
    expect(resolveLinkSession('client', '', s)).toBeNull()
  })
  it('works without storage (private mode) and ignores garbage', () => {
    expect(resolveLinkSession('client', `#t=${TOKEN}`, null)?.token).toBe(TOKEN)
    const s = mem()
    s.setItem('bp-link-worker', '{oops')
    expect(resolveLinkSession('worker', '', s)).toBeNull()
  })
})

describe('draftOwnerFor', () => {
  const live = (localId: string, projectId: string | null, workerName: string | null = 'Март') => ({ localId, token: TOKEN, projectId, projectName: null, workerName, expiresAt: null, usedAt: 0 })
  const dead = (localId: string, projectId: string | null, workerName: string | null = 'Март') => ({ ...live(localId, projectId, workerName), token: null })
  const cur = { localId: 'link:b', projectId: 'p2', workerName: 'Март' }
  it('never moves a draft of another object to this link', () => {
    expect(draftOwnerFor('link:a', 'p1', [dead('link:a', 'p1')], cur)).toBe('link:a')
  })
  it('keeps a draft with its own live link of the same object', () => {
    expect(draftOwnerFor('link:a', 'p2', [live('link:a', 'p2')], cur)).toBe('link:a')
  })
  it('adopts drafts of this object from a dead, unknown or mixed (old) link', () => {
    expect(draftOwnerFor('link:a', 'p2', [dead('link:a', 'p2')], cur)).toBe('link:b')
    expect(draftOwnerFor('link:x', 'p2', [], cur)).toBe('link:b')
    expect(draftOwnerFor('link:a', 'p2', [live('link:a', 'p1')], cur)).toBe('link:b')
    expect(draftOwnerFor('link:a', 'p2', [dead('link:a', 'p2', null)], cur)).toBe('link:b')
  })
  it('never hands a report to the link of another person on a shared phone', () => {
    expect(draftOwnerFor('link:a', 'p2', [dead('link:a', 'p2', 'Яан')], cur)).toBe('link:a')
  })
  it('keeps live links over the limit; only dead ones are dropped', () => {
    const s = mem()
    for (let i = 0; i < 25; i += 1) resolveLinkSession('worker', `#t=${String(i).padStart(2, '0')}${'x'.repeat(41)}`, s, i)
    expect(storedLinks('worker', s).filter((l) => l.token)).toHaveLength(25)
  })
})
