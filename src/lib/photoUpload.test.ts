import { afterEach, describe, expect, it, vi } from 'vitest'
import { uploadValidatedPhoto } from './photoUpload'

const session = vi.hoisted(() => vi.fn())
vi.mock('./supabaseClient', () => ({ supabase: { auth: { getSession: session } } }))
afterEach(() => vi.unstubAllGlobals())

describe('validated photo transport', () => {
  it('sends image bytes to the authenticated API', async () => {
    session.mockResolvedValue({ data: { session: { access_token: 'fixture-token' } }, error: null })
    const fetch = vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({ path: 'project/stage/photo.jpg' }) })
    vi.stubGlobal('fetch', fetch)
    expect(await uploadValidatedPhoto('project/stage/photo.jpg', new Blob(['fixture']))).toEqual({ error: null })
    expect(fetch).toHaveBeenCalledOnce()
    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/photo-upload')
    expect(options.headers.Authorization).toBe('Bearer fixture-token')
    expect(JSON.parse(options.body)).toEqual({ path: 'project/stage/photo.jpg', content_type: 'image/jpeg', base64: 'Zml4dHVyZQ==' })
  })
  it('preserves duplicate status for the offline draft retry', async () => {
    session.mockResolvedValue({ data: { session: { access_token: 'fixture-token' } }, error: null })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({ error: 'photo_already_exists' }) }))
    expect(await uploadValidatedPhoto('path', new Blob(['fixture']))).toEqual({ error: { message: 'photo_already_exists', status: 409, statusCode: '409' } })
  })
  it('does not send an upload without a session', async () => {
    session.mockResolvedValue({ data: { session: null }, error: null })
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
    expect((await uploadValidatedPhoto('path', new Blob(['fixture']))).error?.status).toBe(401)
    expect(fetch).not.toHaveBeenCalled()
  })
})
