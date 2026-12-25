import { bearer, clients, publicError, UUID, type ApiRequest, type ApiResponse } from './_lib/backend.js'
import { sanitizePhoto } from './_lib/photo.js'

const MAX_BODY = 4.5 * 1024 * 1024
export function createPhotoUploadHandler(getClients: typeof clients = clients) {
  return async function handler(req: ApiRequest, res: ApiResponse) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
    let body: Record<string, unknown>
    try {
      const raw = req.body
      if (Buffer.byteLength(typeof raw === 'string' ? raw : JSON.stringify(raw ?? null)) > MAX_BODY)
        return res.status(413).json({ error: 'request_body_too_large' })
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
      body = parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : {}
    } catch { return res.status(400).json({ error: 'invalid_json' }) }
    const token = bearer(req)
    if (!token) return res.status(401).json({ error: 'unauthorized' })
    const path = typeof body.path === 'string' ? body.path : ''
    const parts = path.split('/')
    if (parts.length !== 3 || !UUID.test(parts[0]) || !(parts[1] === 'issues' || UUID.test(parts[1]))
      || !/^[a-z0-9_-][a-z0-9._-]{0,140}\.jpg$/i.test(parts[2]) || parts.some(p => p === '..'))
      return res.status(400).json({ error: 'invalid_photo_path' })
    if (body.content_type !== 'image/jpeg' || typeof body.base64 !== 'string'
      || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(body.base64))
      return res.status(400).json({ error: 'invalid_photo' })
    let bytes = Buffer.from(body.base64, 'base64')
    if (!bytes.length || bytes.length > 2 * 1024 * 1024) return res.status(413).json({ error: 'photo_size_or_type_invalid' })
    let admin, caller
    try { const backend = getClients(); admin = backend.admin; caller = backend.caller(token) }
    catch { return res.status(500).json({ error: 'server_misconfigured' }) }
    const { data: identity, error: authError } = await caller.auth.getUser(token)
    if (authError || !identity.user) return res.status(401).json({ error: 'unauthorized' })
    const { data: profile, error: profileError } = await caller.from('profiles').select('role,company_id').eq('id', identity.user.id).maybeSingle()
    if (profileError || !profile?.company_id || !['gc', 'foreman', 'worker'].includes(profile.role))
      return res.status(403).json({ error: 'forbidden' })
    const { data: allowed, error: accessError } = await caller.rpc('has_project_access', { p_project_id: parts[0] })
    if (accessError || allowed !== true) return res.status(403).json({ error: 'forbidden' })
    const { data: project, error: projectError } = await caller.from('projects').select('id,status').eq('id', parts[0]).eq('company_id', profile.company_id).maybeSingle()
    if (projectError || !project) return res.status(403).json({ error: 'forbidden' })
    if (project.status !== 'active') return res.status(409).json({ error: project.status === 'paused' ? 'project_paused' : 'project_completed' })
    if (parts[1] !== 'issues') {
      const { data: stage, error } = await caller.from('project_stages').select('id').eq('id', parts[1]).eq('project_id', parts[0]).maybeSingle()
      if (error || !stage) return res.status(400).json({ error: 'invalid_photo_path' })
    }
    try { bytes = await sanitizePhoto(bytes, 'image/jpeg') }
    catch { return res.status(400).json({ error: 'invalid_photo' }) }
    // The Storage trigger remains authoritative for trial, pause and quota, including races.
    const { error } = await admin.storage.from('project-photos').upload(path, bytes, { contentType: 'image/jpeg', upsert: false })
    if (error) {
      if ('statusCode' in error && String(error.statusCode) === '409') return res.status(409).json({ error: 'photo_already_exists' })
      const code = publicError(error)
      return res.status(code === 'company_read_only' ? 403 : code === 'project_paused' ? 409
        : code === 'storage_limit_exceeded' ? 413 : 422).json({ error: code === 'request_failed' ? 'photo_upload_failed' : code })
    }
    return res.status(201).json({ path })
  }
}
export default createPhotoUploadHandler()
