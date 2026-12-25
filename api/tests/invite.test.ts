import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createInviteHandler } from '../invite.js'

const callerId = '10000000-0000-4000-8000-000000000001'
const projectId = '20000000-0000-4000-8000-000000000001'

function harness(role: string, companyId = '30000000-0000-4000-8000-000000000001') {
  const profile = { id: callerId, company_id: companyId, role }
  const fakeFactory = ((_url: string, key: string) => {
    if (key === 'anon-key') return {
      auth: { getUser: async () => ({ data: { user: { id: callerId } }, error: null }) },
      from: (_table: string) => ({
        select: () => {
          const query = {
            eq: () => query,
            maybeSingle: async () => ({ data: profile, error: null }),
            in: async (_column: string, _ids: string[]) => ({ data: [], error: null }),
          }
          return query
        },
      }),
    }
    return {}
  }) as never
  const handler = createInviteHandler(fakeFactory)
  const response = {
    code: 0,
    body: undefined as unknown,
    status(code: number) { this.code = code; return this },
    json(body: unknown) { this.body = body },
  }
  return { handler, response }
}

test('missing bearer token returns 401', async () => {
  process.env.SUPABASE_URL = 'https://example.supabase.co'
  process.env.SUPABASE_ANON_KEY = 'anon-key'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key'
  process.env.SITE_URL = 'https://example.test'
  const { handler, response } = harness('gc')
  await handler({ method: 'POST', headers: {} }, response)
  assert.equal(response.code, 401)
})

test('worker returns 403', async () => {
  const { handler, response } = harness('worker')
  await handler({ method: 'POST', headers: { authorization: 'Bearer valid-token' }, body: {} }, response)
  assert.equal(response.code, 403)
})

test('gc cannot invite a user to a foreign project', async () => {
  const { handler, response } = harness('gc')
  await handler({
    method: 'POST', headers: { authorization: 'Bearer valid-token' },
    body: { email: 'new@example.test', full_name: 'New User', role: 'worker', project_ids: [projectId] },
  }, response)
  assert.equal(response.code, 403)
})

test('client invitations are rejected before creating any Auth user', async () => {
  const { handler, response } = harness('gc')
  await handler({ method: 'POST', headers: { authorization: 'Bearer valid-token' },
    body: { email: 'new@example.test', full_name: 'Client', role: 'client' } }, response)
  assert.equal(response.code, 400); assert.deepEqual(response.body, { error: 'invalid_role' })
})
test('invitation defaults to Estonian and supplies locale to Auth email', async () => {
  let metadata: unknown
  const query = { eq() { return this }, async maybeSingle() { return { data: { id: callerId, company_id: 'company', role: 'gc' } } } }
  const factory = ((_url: string, key: string) => key === 'anon-key' ? {
    auth: { getUser: async () => ({ data: { user: { id: callerId } } }) }, from: () => ({ select: () => query }),
  } : {
    rpc: async () => ({ error: null }),
    auth: { admin: { inviteUserByEmail: async (_email: string, options: { data: unknown }) => {
      metadata = options.data; return { data: { user: { id: 'new-user', identities: [{}] } } }
    } } }, from: () => ({ insert: async () => ({ error: null }) }),
  }) as never
  const response = { code: 0, status(code: number) { this.code = code; return this }, json() {} }
  await createInviteHandler(factory)({ method: 'POST', headers: { authorization: 'Bearer token' },
    body: { email: 'new@example.test', full_name: 'Mart', role: 'worker' } }, response)
  assert.equal(response.code, 201); assert.deepEqual(metadata, { full_name: 'Mart', locale: 'et' })
})
