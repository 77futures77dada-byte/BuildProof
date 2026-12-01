import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createWorkerLinkSubmitHandler } from '../worker-link-submit.ts'

const token = 'w'.repeat(43)
const requestId = '20000000-0000-4000-8000-000000000001'
const stageId = '30000000-0000-4000-8000-000000000001'
const photo = { content_type: 'image/jpeg', base64: Buffer.from([0xff, 0xd8, 0xff]).toString('base64') }

function harness(reserveResult: { data?: unknown; error?: { message: string } | null } = { data: { reserved: true }, error: null }) {
  const calls: string[] = []
  const admin = {
    async rpc(name: string) {
      calls.push(name)
      if (name === 'authorize_worker_link') return { data: [{ link_id: '40000000-0000-4000-8000-000000000001', project_id: '50000000-0000-4000-8000-000000000001' }], error: null }
      if (name === 'reserve_worker_link_report_upload') return reserveResult
      if (name === 'submit_worker_link_report') return { data: { report_id: '60000000-0000-4000-8000-000000000001', status: 'accepted' }, error: null }
      return { data: true, error: null }
    },
    storage: { from: () => ({
      async upload() { calls.push('storage.upload'); return { error: null } },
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

test('returns a completed idempotent request without uploading duplicate files', async () => {
  const h = harness({ data: { reserved: false, report_id: '60000000-0000-4000-8000-000000000001', status: 'accepted', duplicate_request: true }, error: null })
  await h.handler(h.req, h.response)
  assert.equal(h.response.code, 200)
  assert.equal(h.calls.includes('storage.upload'), false)
  assert.equal(h.calls.includes('submit_worker_link_report'), false)
})
