import assert from 'node:assert/strict'
import test from 'node:test'
import { publicError } from '../_lib/backend.ts'

test('publicError passes known codes through and hides everything else', () => {
  for (const code of ['project_paused', 'project_not_found', 'project_completed', 'company_read_only',
    'client_request_id_conflict', 'export_rate_limit', 'invalid_upload_size', 'stage_not_found']) {
    assert.equal(publicError({ message: `P0001: ${code}` }), code)
  }
  assert.equal(publicError({ message: 'duplicate key value violates unique constraint "x"' }), 'request_failed')
  assert.equal(publicError(null), 'request_failed')
})
