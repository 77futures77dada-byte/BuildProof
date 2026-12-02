import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClientViewHandler } from '../client-view.js'

test('client view signs only same-project paths and returns only contractor name', async () => {
  const signedInputs: string[][] = []
  const admin = {
    async rpc() {
      return { data: {
        project_id: 'project-a',
        overall_confirmed_percent: 88,
        last_confirmed_at: '2026-12-01T10:00:00.000Z',
        stages: [{ photos: [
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
              if (table === 'projects') return { data: { company_id: 'company-a' }, error: null }
              return { data: { full_name: '  Contractor  ' }, error: null }
            },
          }
        },
      }
    },
    storage: { from: () => ({
      async createSignedUrls(paths: string[]) {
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
    project_id: 'project-a',
    overall_confirmed_percent: 88,
    last_confirmed_at: '2026-12-01T10:00:00.000Z',
    stages: [{ photos: [{ path: 'project-a/report/photo.jpg', url: 'signed-url' }] }],
    contractor_contact: { name: 'Contractor' },
  })
})
