import { describe, expect, it } from 'vitest'
import { hasStoredSession } from './session'

const store = (items: Record<string, string>) => ({ getItem: (k: string) => items[k] ?? null })
const URL_ = 'https://abcd1234.supabase.co'

describe('hasStoredSession', () => {
  it('finds the session supabase-js keeps for this project', () => {
    expect(hasStoredSession(URL_, store({ 'sb-abcd1234-auth-token': JSON.stringify({ access_token: 'a', refresh_token: 'r' }) }))).toBe(true)
  })
  it('ignores another project, an empty or broken value and a missing storage', () => {
    expect(hasStoredSession(URL_, store({ 'sb-other-auth-token': JSON.stringify({ refresh_token: 'r' }) }))).toBe(false)
    expect(hasStoredSession(URL_, store({ 'sb-abcd1234-auth-token': 'null' }))).toBe(false)
    expect(hasStoredSession(URL_, store({ 'sb-abcd1234-auth-token': '{oops' }))).toBe(false)
    expect(hasStoredSession(URL_, null)).toBe(false)
    expect(hasStoredSession(undefined, store({}))).toBe(false)
  })
})
