import { describe, expect, it } from 'vitest'
import { ReviewError, reviewFailureFrom, reviewFailureOf, writeLockKey, writeLockOf } from './writeLock'

describe('writeLockOf (R1-9, owner decision 2)', () => {
  it('trial over wins over any object state', () => {
    expect(writeLockOf(false, 'active')).toBe('read_only')
    expect(writeLockOf(false, 'paused')).toBe('read_only')
  })
  it('a paused or completed object is locked while the firm can write', () => {
    expect(writeLockOf(true, 'paused')).toBe('paused')
    expect(writeLockOf(true, 'completed')).toBe('completed')
  })
  it('unknown firm state is not a lock (no false «read-only» while loading)', () => {
    expect(writeLockOf(null, 'active')).toBeNull()
    expect(writeLockOf(null)).toBeNull()
    expect(writeLockOf(true, null)).toBeNull()
  })
  it('has an i18n key per lock', () => {
    expect(writeLockKey('read_only')).toBe('account.lock.read_only')
  })
})

describe('reviewFailureOf', () => {
  const pg = (code: string) => JSON.stringify({ code: 'P0001', message: code })
  it('names the server reason', () => {
    expect(reviewFailureOf(400, pg('company_read_only'))).toBe('read_only')
    expect(reviewFailureOf(400, pg('project_paused'))).toBe('paused')
    expect(reviewFailureOf(400, pg('project_completed'))).toBe('completed')
    expect(reviewFailureOf(400, pg('report_not_reviewable'))).toBe('not_reviewable')
  })
  it('tells an expired session and a dropped connection apart from the rest', () => {
    expect(reviewFailureOf(401, '{"message":"JWT expired"}')).toBe('auth')
    expect(reviewFailureOf(null, '')).toBe('network')
    expect(reviewFailureOf(500, 'boom')).toBe('other')
  })
  it('reads the reason back from a thrown value', () => {
    expect(reviewFailureFrom(new ReviewError('paused'))).toBe('paused')
    expect(reviewFailureFrom(new TypeError('Failed to fetch'))).toBe('network')
  })
})
