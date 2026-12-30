import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import en from '../i18n/locales/en.json'
import et from '../i18n/locales/et.json'
import ru from '../i18n/locales/ru.json'
import { inviteResultOf } from './inviteResult'

const codes = [...readFileSync('api/invite.ts', 'utf8').matchAll(/error: '([a-z_]+)'/g)].map((m) => m[1])
const lookup = (dict: unknown, key: string) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict)

describe('inviteResultOf', () => {
  it('says «sent» only for 201 with a user id', () => {
    expect(inviteResultOf(201, { user_id: 'u1' })).toMatchObject({ key: 'invite.sent', sent: true })
    for (const [status, body] of [[200, null], [201, null], [201, {}], [200, { user_id: 'u1' }]] as const) {
      expect(inviteResultOf(status, body).sent).toBe(false)
    }
  })

  it('has a text in every language for every error code of api/invite.ts', () => {
    expect(codes).toContain('invite_failed')
    for (const code of codes) {
      const result = inviteResultOf(500, { error: code })
      expect(result.sent).toBe(false)
      for (const dict of [et, ru, en]) expect(lookup(dict, result.key), `${code} → ${result.key}`).toBeTypeOf('string')
    }
  })

  it('does not guess when there was no readable answer', () => {
    expect(inviteResultOf(null, null).key).toBe('invite.noAnswer')
    expect(inviteResultOf(504, null).key).toBe('invite.noAnswer')
  })

  it('offers no link where links are refused as well', () => {
    expect(inviteResultOf(403, { error: 'company_read_only' }).offerLink).toBe(false)
    expect(inviteResultOf(401, { error: 'unauthorized' }).offerLink).toBe(false)
  })
})
