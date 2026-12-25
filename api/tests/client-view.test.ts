import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClientViewHandler } from '../client-view.js'

test('client view signs only same-project paths and removes internal fields and chooses the responsible contractor', async () => {
  const signedInputs: string[][] = []
  const admin = {
    async rpc() {
      return { data: {
        project_id: 'project-a',
        overall_confirmed_percent: 88,
        last_confirmed_at: '2026-12-01T10:00:00.000Z',
        stages: [{ review_code: 'internal-review', review_note: 'private note', photos: [
          { path: 'project-a/report/photo.jpg' },
          { path: 'project-b/foreign.jpg' },
          { path: 'project-a/../project-b/traversal.jpg' },
        ] }],
      }, error: null }
    },
    from(table: string) {
      return {
        select() {
          return {
            eq() { return this },
            order() { return this },
            limit() { return this },
            async maybeSingle() {
              if (table === 'projects') return { data: { company_id: 'company-a', responsible_gc_id: 'owner-a' }, error: null }
              if (table === 'companies') return { data: { name: 'Firm', contact_phone: '+37255555', contact_email: 'info@firm.ee' }, error: null }
              return { data: { full_name: '  Contractor  ' }, error: null }
            },
          }
        },
      }
    },
    storage: { from: () => ({
      async createSignedUrls(paths: string[], ttl: number) {
        assert.equal(ttl, 3600)
        signedInputs.push(paths)
        return { data: paths.map(() => ({ signedUrl: 'signed-url' })), error: null }
      },
    }) },
  }
  const handler = createClientViewHandler((() => ({ admin })) as never)
  const response = {
    code: 0,
    body: undefined as unknown,
    status(code: number) { this.code = code; return this },
    json(body: unknown) { this.body = body },
  }

  await handler({ method: 'GET', headers: { authorization: `Bearer ${'c'.repeat(43)}` } }, response)

  assert.equal(response.code, 200)
  assert.deepEqual(signedInputs, [['project-a/report/photo.jpg']])
  assert.deepEqual(response.body, {
    overall_confirmed_percent: 88,
    last_confirmed_at: '2026-12-01T10:00:00.000Z',
    stages: [{ photos: [{ url: 'signed-url' }] }],
    contractor_contact: { company_name: 'Firm', name: 'Contractor', phone: '+37255555', email: 'info@firm.ee' },
  })
})
