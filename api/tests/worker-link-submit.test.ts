import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { createWorkerLinkSubmitHandler } from '../worker-link-submit.js'

const token = 'w'.repeat(43)
const requestId = '20000000-0000-4000-8000-000000000001'
const stageId = '30000000-0000-4000-8000-000000000001'
const photo = { content_type: 'image/jpeg', base64: (await sharp(readFileSync('supabase/seed/photos/1.jpg')).jpeg().toBuffer()).toString('base64') }

function harness(
  reserveResult: { data?: unknown; error?: { message: string; code?: string } | null } = { data: { reserved: true }, error: null },
  submitResult: { data?: unknown; error?: { message: string; code?: string } | null } = {
    data: { report_id: '60000000-0000-4000-8000-000000000001', status: 'accepted' }, error: null,
  },
  uploadError: { message: string } | null = null,
) {
  const calls: string[] = []
  const admin = {
    async rpc(name: string) {
      calls.push(name)
      if (name === 'authorize_worker_link') return { data: [{ link_id: '40000000-0000-4000-8000-000000000001', project_id: '50000000-0000-4000-8000-000000000001' }], error: null }
      if (name === 'reserve_worker_link_report_upload') return reserveResult
      if (name === 'submit_worker_link_report') return submitResult
      return { data: true, error: null }
    },
    storage: { from: () => ({
      async upload() { calls.push('storage.upload'); return { error: uploadError } },
      async remove() { calls.push('storage.remove'); return { error: null } },
    }) },
  }
  const handler = createWorkerLinkSubmitHandler((() => ({ admin })) as never)
  const response = {
    code: 0,
    body: undefined as unknown,
    status(code: number) { this.code = code; return this },
    json(body: unknown) { this.body = body },
  }
  const req = {
    method: 'POST', headers: { authorization: `Bearer ${token}` },
    body: { stage_id: stageId, client_request_id: requestId, claimed_percent: 5,
      device_time: new Date().toISOString(), photos: [photo] },
  }
  return { calls, handler, req, response }
}

test('reserves the hourly slot before writing any photo', async () => {
  const h = harness()
  await h.handler(h.req, h.response)
  assert.equal(h.response.code, 200)
  assert.ok(h.calls.indexOf('reserve_worker_link_report_upload') < h.calls.indexOf('storage.upload'))
  assert.ok(h.calls.indexOf('storage.upload') < h.calls.indexOf('submit_worker_link_report'))
})

test('rejects a rate-limited link before storage is touched', async () => {
  const h = harness({ data: null, error: { message: 'worker_link_rate_limit' } })
  await h.handler(h.req, h.response)
  assert.equal(h.response.code, 429)
  assert.equal(h.calls.includes('storage.upload'), false)
})

test('returns a safe conflict when a request ID belongs to another project', async () => {
  const h = harness({ data: null, error: { message: 'client_request_id_conflict' } })
  await h.handler(h.req, h.response)
  assert.equal(h.response.code, 409)
  assert.deepEqual(h.response.body, { error: 'client_request_id_conflict' })
  assert.equal(h.calls.includes('storage.upload'), false)
})

test('returns a completed idempotent request without uploading duplicate files', async () => {
  const h = harness({ data: { reserved: false, report_id: '60000000-0000-4000-8000-000000000001', status: 'accepted', duplicate_request: true }, error: null })
  await h.handler(h.req, h.response)
  assert.equal(h.response.code, 200)
  assert.equal(h.calls.includes('storage.upload'), false)
  assert.equal(h.calls.includes('submit_worker_link_report'), false)
  assert.equal(h.calls.includes('storage.remove'), false)
})

test('keeps uploaded photos and reservation when RPC outcome is ambiguous', async () => {
  const h = harness(undefined, { data: null, error: { message: 'fetch failed' } })
  await h.handler(h.req, h.response)
  assert.equal(h.response.code, 503)
  assert.deepEqual(h.response.body, { error: 'submission_outcome_unknown', client_request_id: requestId })
  assert.equal(h.calls.includes('storage.remove'), false)
  assert.equal(h.calls.includes('cancel_worker_link_report_upload'), false)
})

test('treats a statement timeout response as an ambiguous RPC outcome', async () => {
  const h = harness(undefined, { data: null, error: { code: '57014', message: 'statement timeout' } })
  await h.handler(h.req, h.response)
  assert.equal(h.response.code, 503)
  assert.equal(h.calls.includes('storage.remove'), false)
  assert.equal(h.calls.includes('cancel_worker_link_report_upload'), false)
})

test('cleans uploaded files only after a definite database rejection', async () => {
  const h = harness(undefined, { data: null, error: { code: 'P0001', message: 'project_paused' } })
  await h.handler(h.req, h.response)
  assert.equal(h.response.code, 409)
  assert.equal(h.calls.includes('storage.remove'), true)
  assert.equal(h.calls.includes('cancel_worker_link_report_upload'), true)
})

test('rejects a request exceeding Content-Length before touching photos or backend', async () => {
  const h = harness()
  h.req.headers['content-length'] = String(5 * 1024 * 1024)
  await h.handler(h.req, h.response)
  assert.equal(h.response.code, 413)
  assert.deepEqual(h.response.body, { error: 'request_body_too_large' })
  assert.equal(h.calls.length, 0)
})

test('rejects an oversized parsed body even when Content-Length is understated', async () => {
  const h = harness()
  h.req.headers['content-length'] = '64'
  h.req.body = { payload: 'x'.repeat(5 * 1024 * 1024) }
  await h.handler(h.req, h.response)
  assert.equal(h.response.code, 413)
  assert.deepEqual(h.response.body, { error: 'request_body_too_large' })
  assert.equal(h.calls.length, 0)
})

for (const [code, status] of [['company_read_only', 403], ['project_paused', 409], ['storage_limit_exceeded', 400],
  ['company_storage_limit_exceeded', 400], ['company_project_limit_exceeded', 400], ['decrease_reason_required', 400], ['invalid_decrease_reason', 400]] as const) {
  test(`reservation error ${code} survives and writes no photo`, async () => {
    const h = harness({ error: { message: code }, data: null }); await h.handler(h.req, h.response)
    assert.equal(h.response.code, status); assert.deepEqual(h.response.body, { error: code })
    assert.equal(h.calls.includes('storage.upload'), false)
  })
}
test('invalid JSON is 400, not a size error', async () => {
  const h = harness(); await h.handler({ ...h.req, body: '{bad' }, h.response)
  assert.equal(h.response.code, 400); assert.deepEqual(h.response.body, { error: 'invalid_json' }); assert.equal(h.calls.length, 0)
})

test('lazy platform JSON parsing failure is 400 before any backend call', async () => {
  const h = harness()
  const req = { ...h.req, get body() { throw new SyntaxError('Unexpected token') } }
  await h.handler(req, h.response)
  assert.equal(h.response.code, 400)
  assert.deepEqual(h.response.body, { error: 'invalid_json' })
  assert.deepEqual(h.calls, [])
})

test('raw body uses actual bytes, without JSON string escaping inflation', async () => {
  const h = harness()
  await h.handler({ ...h.req, body: '\\'.repeat(3 * 1024 * 1024) }, h.response)
  assert.equal(h.response.code, 400)
  assert.deepEqual(h.response.body, { error: 'invalid_json' })
  assert.deepEqual(h.calls, [])
})
test('rate limit includes retry_after', async () => {
  const h = harness({ error: { message: 'worker_link_rate_limit' } }); await h.handler(h.req, h.response)
  assert.deepEqual(h.response.body, { error: 'worker_link_rate_limit', retry_after: 3600 })
})
test('EXIF-bearing fallback is refused before upload', async () => {
  const h = harness(); h.req.body.photos = [{ content_type: 'image/jpeg', base64: Buffer.concat([Buffer.from([255,216,255]), Buffer.from('Exif\0\0GPS')]).toString('base64') }]
  await h.handler(h.req, h.response); assert.equal(h.response.code, 400)
  assert.deepEqual(h.response.body, { error: 'photo_metadata_not_allowed' }); assert.equal(h.calls.length, 0)
})

test('Storage failure is 422 photo_upload_failed and cancels the reservation', async () => {
  const h = harness(undefined, undefined, { message: 'backend unavailable' })
  await h.handler(h.req, h.response)
  assert.equal(h.response.code, 422); assert.deepEqual(h.response.body, { error: 'photo_upload_failed' })
  assert.ok(h.calls.includes('cancel_worker_link_report_upload')); assert.ok(!h.calls.includes('submit_worker_link_report'))
})
