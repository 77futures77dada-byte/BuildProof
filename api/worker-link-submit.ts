import { createHash, randomUUID } from 'node:crypto'
import { bearer, clients, publicError, UUID, type ApiRequest, type ApiResponse } from './_lib/backend.js'
import { sanitizePhoto } from './_lib/photo.js'

const MAX_FILE = 2 * 1024 * 1024
const MAX_TOTAL = 3 * 1024 * 1024
const MAX_BODY_BYTES = 4.5 * 1024 * 1024
const MIME_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
type PhotoInput = { base64?: unknown; content_type?: unknown }

function bodySizeError(req: ApiRequest): 'request_body_too_large' | 'invalid_json' | null {
  const raw = req.headers['content-length'] ?? req.headers['Content-Length']
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value !== undefined) {
    if (!/^\d+$/.test(value)) return 'invalid_json'
    if (Number(value) > MAX_BODY_BYTES) return 'request_body_too_large'
  }
  try {
    // Vercel may parse lazily: even reading body can throw a JSON syntax error.
    const body = req.body
    const raw = typeof body === 'string' ? body : JSON.stringify(body ?? null)
    return Buffer.byteLength(raw) > MAX_BODY_BYTES ? 'request_body_too_large' : null
  } catch { return 'invalid_json' }
}

function isDefiniteRpcError(error: { code?: string; message?: string } | null | undefined) {
  if (!error || /timeout|timed out|network|fetch failed|connection|socket|econn|etimedout/i.test(error.message ?? '')) return false
  if (typeof error.code !== 'string' || !/^[0-9A-Z]{5}$/.test(error.code)) return false
  return !error.code.startsWith('08') && !['57014','57P01','57P02','57P03','PGRST003'].includes(error.code)
}

function imageOk(data: Buffer, mime: string) {
  if (mime === 'image/jpeg') return data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
  if (mime === 'image/png') return data.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
  return mime === 'image/webp' && data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP'
}

export function createWorkerLinkSubmitHandler(getClients: typeof clients = clients) {
  return async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const bodyError = bodySizeError(req)
  if (bodyError) return res.status(bodyError === 'request_body_too_large' ? 413 : 400).json({ error: bodyError })
  if (typeof req.body === 'string') {
    try { req.body = JSON.parse(req.body) } catch { return res.status(400).json({ error: 'invalid_json' }) }
  }
  const token = bearer(req)
  if (!token || token.length < 32 || token.length > 128) return res.status(401).json({ error: 'invalid_worker_link' })
  const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
  if (typeof body.stage_id !== 'string' || !UUID.test(body.stage_id)
    || typeof body.client_request_id !== 'string' || !UUID.test(body.client_request_id)) return res.status(400).json({ error: 'invalid_report' })
  const claimed = Number(body.claimed_percent)
  if (!Number.isInteger(claimed) || claimed < 0 || claimed > 100) return res.status(400).json({ error: 'invalid_percent' })
  const deviceTime = typeof body.device_time === 'string' ? Date.parse(body.device_time) : NaN
  const takenTime = typeof body.taken_at === 'string' ? Date.parse(body.taken_at) : null
  if (!Number.isFinite(deviceTime) || (takenTime !== null && !Number.isFinite(takenTime))) return res.status(400).json({ error: 'invalid_time' })
  const decreaseReason = body.decrease_reason === undefined ? null : body.decrease_reason
  if (decreaseReason !== null && !['rework','count_error','demolition'].includes(String(decreaseReason))) return res.status(400).json({ error: 'invalid_decrease_reason' })
  if (!Array.isArray(body.photos) || body.photos.length < 1 || body.photos.length > 5) return res.status(400).json({ error: 'invalid_photo_count' })
  const photos: Array<{ data: Buffer; mime: string; ext: string }> = []
  let total = 0
  for (const value of body.photos as PhotoInput[]) {
    const mime = typeof value?.content_type === 'string' ? value.content_type.toLowerCase() : ''
    const encoded = typeof value?.base64 === 'string' ? value.base64.replace(/^data:[^;]+;base64,/, '') : ''
    if (!MIME_EXT[mime] || !encoded || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded))
      return res.status(400).json({ error: 'invalid_photo' })
    const data = Buffer.from(encoded, 'base64')
    if (!data.length || data.length > MAX_FILE || !imageOk(data, mime)) return res.status(413).json({ error: 'photo_size_or_type_invalid' })
    // Reject metadata-bearing fallback files; normal canvas-compressed uploads have none.
    if (data.includes(Buffer.from([0xff, 0xe1])) || data.includes(Buffer.from('XMP')) || data.includes(Buffer.from('Exif')) || data.includes(Buffer.from('eXIf')) || data.includes(Buffer.from('EXIF')))
      return res.status(400).json({ error: 'photo_metadata_not_allowed' })
    total += data.length
    if (total > MAX_TOTAL) return res.status(413).json({ error: 'total_photo_size_exceeded' })
    photos.push({ data, mime, ext: MIME_EXT[mime] })
  }
  let admin
  try { admin = getClients().admin } catch { return res.status(500).json({ error: 'server_misconfigured' }) }
  const { data: linkRows, error: authError } = await admin.rpc('authorize_worker_link', { p_token: token })
  const link = Array.isArray(linkRows) ? linkRows[0] : null
  if (authError || !link) return res.status(401).json({ error: authError ? publicError(authError) : 'worker_link_not_found' })
  try {
    for (const photo of photos) photo.data = await sanitizePhoto(photo.data, photo.mime)
  } catch { return res.status(400).json({ error: 'invalid_photo' }) }
  if (photos.reduce((sum, photo) => sum + photo.data.length, 0) > MAX_TOTAL)
    return res.status(413).json({ error: 'total_photo_size_exceeded' })
  const { data: reservation, error: reservationError } = await admin.rpc('reserve_worker_link_report_upload', {
    p_token: token, p_client_request_id: body.client_request_id,
  })
  if (reservationError) {
    const code = publicError(reservationError)
    return res.status(code === 'worker_link_rate_limit' ? 429 : code === 'invalid_worker_link' ? 401
      : code === 'worker_link_upload_in_progress' || code === 'project_completed' || code === 'project_paused' || code === 'client_request_id_conflict' ? 409
        : code === 'company_read_only' ? 403 : 400)
      .json({ error: code, ...(code === 'worker_link_rate_limit' ? { retry_after: 3600 } : {}) })
  }
  if (reservation && reservation.reserved === false) {
    if (reservation.duplicate_request && reservation.report_id) {
      return res.status(200).json({ report_id: reservation.report_id, status: reservation.status, duplicate_request: true })
    }
    return res.status(409).json({ error: 'worker_link_upload_in_progress' })
  }
  const uploaded: string[] = []
  for (const photo of photos) {
    const path = `${link.project_id}/worker-links/${link.link_id}/${randomUUID()}.${photo.ext}`
    const { error } = await admin.storage.from('project-photos').upload(path, photo.data, { contentType: photo.mime, upsert: false })
    if (error) {
      if (uploaded.length) await admin.storage.from('project-photos').remove(uploaded)
      await admin.rpc('cancel_worker_link_report_upload', { p_token: token, p_client_request_id: body.client_request_id })
      const code = publicError(error)
      return res.status(code === 'storage_limit_exceeded' || code === 'company_storage_limit_exceeded' ? 413
        : code === 'company_project_limit_exceeded' ? 409 : code === 'company_read_only' ? 403 : 422)
        .json({ error: code === 'request_failed' ? 'photo_upload_failed' : code })
    }
    uploaded.push(path)
  }
  const hash = createHash('sha256').update(Buffer.concat(photos.map((p) => p.data))).digest('hex')
  const { data, error } = await admin.rpc('submit_worker_link_report', {
    p_token: token, p_stage_id: body.stage_id, p_claimed_percent: claimed,
    p_taken_at: takenTime === null ? null : new Date(takenTime).toISOString(),
    p_device_time: new Date(deviceTime).toISOString(), p_photo_paths: uploaded,
    p_content_hash: hash, p_client_request_id: body.client_request_id,p_decrease_reason: decreaseReason,
  })
  if (error) {
    if (!isDefiniteRpcError(error)) {
      return res.status(503).json({ error: 'submission_outcome_unknown', client_request_id: body.client_request_id })
    }
    await admin.storage.from('project-photos').remove(uploaded)
    await admin.rpc('cancel_worker_link_report_upload', { p_token: token, p_client_request_id: body.client_request_id })
    const code = publicError(error)
    return res.status(code === 'worker_link_rate_limit' ? 429 : code === 'invalid_worker_link' ? 401
      : code === 'project_completed' || code === 'project_paused' || code === 'client_request_id_conflict' ? 409
        : code === 'company_read_only' ? 403 : 400).json({ error: code, ...(code === 'worker_link_rate_limit' ? { retry_after: 3600 } : {}) })
  }
  if (data?.duplicate_request) await admin.storage.from('project-photos').remove(uploaded)
  return res.status(200).json(data)
  }
}

export default createWorkerLinkSubmitHandler()
