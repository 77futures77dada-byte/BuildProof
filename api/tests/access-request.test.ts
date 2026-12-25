import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAccessRequestHandler } from '../access-request.js'

function harness() {
  process.env.ACCESS_REQUEST_IP_SECRET = 'test-secret-only'
  const rows: Record<string, unknown>[] = []
  const handler = createAccessRequestHandler((() => ({ admin: { async rpc(_name: string, row: Record<string, unknown>) {
    if (rows.filter(r => r.p_ip_hash === row.p_ip_hash).length >= 5 || rows.filter(r => r.p_email === row.p_email).length >= 3)
      return { error: { message: 'rate_limited' } }
    rows.push(row); return { data: 'id', error: null }
  } } })) as never)
  const response = { code: 0, body: undefined as unknown,
    status(code: number) { this.code = code; return this }, json(body: unknown) { this.body = body } }
  const request = { method: 'POST', headers: { 'x-vercel-forwarded-for': '192.0.2.1' },
    body: { name: 'Mart', company: 'Firma', email: 'mart@firma.ee', objects_bucket: '2-3', locale: 'et' } }
  return { rows, handler, response, request }
}
test('empty access request is rejected without storing anything', async () => {
  const h = harness(); await h.handler({ method: 'POST', headers: {}, body: {} }, h.response)
  assert.equal(h.response.code, 400); assert.equal(h.rows.length, 0)
})
test('valid access request returns 201 after insert and stores only an IP digest', async () => {
  const h = harness(); await h.handler(h.request, h.response)
  assert.equal(h.response.code, 201); assert.deepEqual(h.response.body, { ok: true })
  assert.equal(h.rows.length, 1); assert.match(String(h.rows[0].p_ip_hash), /^[a-f0-9]{64}$/)
  assert.equal(JSON.stringify(h.rows).includes('192.0.2.1'), false)
})
test('sixth request from an IP is limited and not inserted', async () => {
  const h = harness()
  for (let i = 0; i < 6; i++) await h.handler({ ...h.request, body: { ...h.request.body, email: `user${i}@firma.ee` } }, h.response)
  assert.equal(h.response.code, 429); assert.deepEqual(h.response.body, { error: 'rate_limited', retry_after: 3600 })
  assert.equal(h.rows.length, 5)
})
test('fourth request for an email across IPs is limited', async () => {
  const h = harness()
  for (let i = 1; i < 5; i++) await h.handler({ ...h.request, headers: { 'x-vercel-forwarded-for': `192.0.2.${i}` } }, h.response)
  assert.equal(h.response.code, 429); assert.equal(h.rows.length, 3)
})
test('untrusted forwarding headers cannot bypass the IP quota', async () => {
  const h = harness(); await h.handler({ ...h.request, headers: { 'x-forwarded-for': '192.0.2.1' } }, h.response)
  assert.equal(h.response.code, 503); assert.equal(h.rows.length, 0)
})

test('optional company/object count match the existing access form', async () => {
  const h = harness(); await h.handler({ ...h.request, body: { name: 'Mart', email: 'mart@firma.ee' } }, h.response)
  assert.equal(h.response.code, 201); assert.equal(h.rows[0].p_company, ''); assert.equal(h.rows[0].p_objects_bucket, null)
})
