import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deleteCompany } from '../../scripts/lib/delete-company.mjs'

function harness(failStorage = false) {
  const files = new Set(['p/folder/a.jpg', 'p/b.jpg'])
  const users = new Set(['u'])
  let companyRows = 1
  const calls: string[] = []
  const job = { id: 'job', status: 'storage_pending', project_ids: ['p'], user_ids: ['u'] }
  const storage = {
    async list(prefix: string) {
      const entries = new Map<string, { name: string; id: string | null }>()
      for (const file of files) if (file.startsWith(`${prefix}/`)) {
        const rest = file.slice(prefix.length + 1), name = rest.split('/')[0]
        entries.set(name, { name, id: rest.includes('/') ? null : file })
      }
      return { data: [...entries.values()], error: null }
    },
    async remove(paths: string[]) {
      calls.push('remove')
      if (failStorage) return { error: { message: 'storage unavailable' } }
      paths.forEach(p => files.delete(p)); return { error: null }
    },
  }
  const admin = {
    storage: { from: () => storage },
    from: () => ({ select: () => ({ eq: async () => ({ data: [{ id: 'p' }] }) }) }),
    auth: { admin: { async deleteUser(id: string) { calls.push('auth'); users.delete(id); return { error: null } } } },
    async rpc(name: string) {
      calls.push(name)
      if (name === 'finalize_company_deletion') { assert.equal(files.size, 0); companyRows = 0; job.status = 'auth_pending' }
      if (name === 'complete_company_deletion') { assert.equal(users.size, 0); job.status = 'completed' }
      return { data: job, error: null }
    },
  }
  return { admin, files, users, calls, rows: () => companyRows }
}
test('company deletion defaults to a read-only inventory', async () => {
  const h = harness(); const result = await deleteCompany(h.admin, 'company', 'operator')
  assert.equal(result.dry_run, true); assert.equal(result.files, 2)
  assert.deepEqual(h.calls, []); assert.equal(h.files.size, 2); assert.equal(h.rows(), 1)
})
test('explicit deletion removes Storage before rows, then Auth; retries are idempotent', async () => {
  const h = harness(); await deleteCompany(h.admin, 'company', 'operator', true)
  assert.equal(h.files.size, 0); assert.equal(h.rows(), 0); assert.equal(h.users.size, 0)
  assert.deepEqual(h.calls, ['begin_company_deletion', 'remove', 'finalize_company_deletion', 'auth', 'complete_company_deletion'])
  const result = await deleteCompany(h.admin, 'company', 'operator', true)
  assert.equal(result.status, 'completed')
})
test('Storage failure leaves database and Auth intact for a retry', async () => {
  const h = harness(true)
  await assert.rejects(() => deleteCompany(h.admin, 'company', 'operator', true), /storage_delete_failed/)
  assert.equal(h.rows(), 1); assert.equal(h.users.size, 1); assert.equal(h.calls.includes('finalize_company_deletion'), false)
})
