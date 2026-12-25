import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('./supabaseClient', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }))

const { ContactSaveError, contactSaveFailureOf, isValidContactEmail, isValidContactPhone, saveContractorContact } = await import('./contractorContact')

describe('contractor contact validation', () => {
  it('accepts an empty phone (clears it) and Estonian numbers', () => {
    expect(isValidContactPhone('')).toBe(true)
    expect(isValidContactPhone('  ')).toBe(true)
    expect(isValidContactPhone('+372 5646 9689')).toBe(true)
    expect(isValidContactPhone('(+372) 5646-9689')).toBe(true)
  })
  it('rejects letters, too few digits and more than 40 characters', () => {
    expect(isValidContactPhone('call me')).toBe(false)
    expect(isValidContactPhone('+372')).toBe(false)
    expect(isValidContactPhone('1'.repeat(41))).toBe(false)
  })
  it('e-mail follows the server rule of migration 021', () => {
    expect(isValidContactEmail('')).toBe(true)
    expect(isValidContactEmail('info@firma.ee')).toBe(true)
    expect(isValidContactEmail('info@firma')).toBe(false)
    expect(isValidContactEmail('in fo@firma.ee')).toBe(false)
    expect(isValidContactEmail(`${'a'.repeat(250)}@b.ee`)).toBe(false)
  })
})

describe('saveContractorContact', () => {
  beforeEach(() => rpc.mockReset())
  it('calls set_contractor_contact with trimmed values', async () => {
    rpc.mockResolvedValue({ error: null })
    await saveContractorContact(' +372 5646 9689 ', ' info@firma.ee ')
    expect(rpc).toHaveBeenCalledWith('set_contractor_contact', { p_phone: '+372 5646 9689', p_email: 'info@firma.ee' })
  })
  it('maps server errors to a reason', async () => {
    rpc.mockResolvedValue({ error: { message: 'company_read_only' } })
    await expect(saveContractorContact('', '')).rejects.toMatchObject({ failure: 'read_only' })
    rpc.mockResolvedValue({ error: { message: 'invalid_contact' } })
    await expect(saveContractorContact('', '')).rejects.toBeInstanceOf(ContactSaveError)
    expect(contactSaveFailureOf({ message: 'forbidden' })).toBe('forbidden')
    expect(contactSaveFailureOf(new Error('boom'))).toBe('other')
  })
})
