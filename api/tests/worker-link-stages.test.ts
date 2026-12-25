import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createWorkerLinkStagesHandler } from '../worker-link-stages.js'
for (const code of ['worker_link_revoked', 'worker_link_expired', 'worker_link_not_found']) {
  test(`worker GET returns 401 ${code} without project data`, async () => {
    let lookup = false
    const handler = createWorkerLinkStagesHandler((() => ({ admin: {
      rpc: async () => ({ error: { message: code } }), from() { lookup = true; throw Error('unexpected') },
    } })) as never)
    const res = { code: 0, body: undefined as unknown, status(n: number) { this.code = n; return this }, json(b: unknown) { this.body = b } }
    await handler({ method: 'GET', headers: { authorization: `Bearer ${'w'.repeat(43)}` } }, res)
    assert.equal(res.code, 401); assert.deepEqual(res.body, { error: code }); assert.equal(lookup, false)
  })
}
test('worker GET preserves the read-only flag without changing project status', async () => {
  const query = { eq() { return this }, maybeSingle: async () => ({ data: { name: 'Site' } }) }
  const handler = createWorkerLinkStagesHandler((() => ({ admin: {
    rpc: async () => ({ data: { project_id: 'p', company_can_write: false, project_status: 'paused', stages: [] } }),
    from: () => ({ select: () => query }),
  } })) as never)
  const res = { code: 0, body: undefined as unknown, status(n: number) { this.code = n; return this }, json(b: unknown) { this.body = b } }
  await handler({ method: 'GET', headers: { authorization: `Bearer ${'w'.repeat(43)}` } }, res)
  assert.equal(res.code, 200)
  assert.deepEqual(res.body, { project_id: 'p', company_can_write: false, project_status: 'paused', stages: [], project_name: 'Site' })
})
