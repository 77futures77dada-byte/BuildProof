import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabaseClient', () => ({ supabase: {} }))
import { classifyDraftError } from './draftTransport'
import { PERMANENT_ERRORS } from './drafts'

// Errors as uploadValidatedPhoto returns them: { message: <server code>, status, statusCode }.
const api = (status: number, code?: string) => ({ message: code ?? 'photo_upload_failed', status, statusCode: String(status) })

describe('classifyDraftError: /api/photo-upload answers', () => {
  it('a refused photo is photo_invalid and is not retried', () => {
    expect(classifyDraftError(api(413, 'photo_size_or_type_invalid'))).toBe('photo_invalid')
    expect(classifyDraftError(api(400, 'invalid_photo'))).toBe('photo_invalid')
    expect(classifyDraftError(api(413))).toBe('photo_invalid')
    expect(PERMANENT_ERRORS.has('photo_invalid')).toBe(true)
  })
  it('a bad path stays invalid_photo_path (not photo_invalid)', () => {
    expect(classifyDraftError(api(400, 'invalid_photo_path'))).toBe('invalid_photo_path')
  })
  it('server codes keep their meaning', () => {
    expect(classifyDraftError(api(401, 'unauthorized'))).toBe('auth')
    expect(classifyDraftError(api(403, 'company_read_only'))).toBe('read_only')
    expect(classifyDraftError(api(409, 'project_paused'))).toBe('project_paused')
    expect(classifyDraftError(api(409, 'project_completed'))).toBe('project_completed')
  })
})
