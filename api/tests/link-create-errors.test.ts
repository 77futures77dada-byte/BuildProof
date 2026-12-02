import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClientLinksHandler } from '../client-links.ts'
import { createWorkerLinksHandler } from '../worker-links.ts'

const projectId = '20000000-0000-4000-8000-000000000001'
const caller = {
  user: { id: '10000000-0000-4000-8000-000000000001' },
  companyId: '30000000-0000-4000-8000-000000000001',
}

function harness(handlerFactory: typeof createWorkerLinksHandler | typeof createClientLinksHandler, code: string) {
  const admin = {
    from() {
      const query = {
        eq() { return query },
        async maybeSingle() { return { data: { id: projectId }, error: null } },
      }
      return { select() { return query } }
    },
    async rpc() { return { data: null, error: { message: `P0001: ${code}` } } },
  }
  const getOwner = (async () => ({ ...caller, admin })) as never
  const handler = handlerFactory(getOwner)
  const response = {
    code: 0,
    body: undefined as unknown,
    status(status: number) { this.code = status; return this },
    json(body: unknown) { this.body = body },
  }
  const req = {
    method: 'POST', headers: {},
    body: { action: 'create', project_id: projectId, display_name: 'Named link' },
  }
  return { handler, response, req }
}

for (const [factory, label, linkLimit] of [
  [createWorkerLinksHandler, 'worker', 'worker_link_limit'],
  [createClientLinksHandler, 'client', 'client_link_limit'],
] as const) {
  for (const [code, status] of [
    ['company_read_only', 403], ['project_paused', 409], ['project_completed', 409], [linkLimit, 409],
  ] as const) {
    test(`${label} link creation returns ${code}`, async () => {
      const h = harness(factory, code)
      await h.handler(h.req, h.response)
      assert.equal(h.response.code, status)
      assert.deepEqual(h.response.body, { error: code })
    })
  }
}
