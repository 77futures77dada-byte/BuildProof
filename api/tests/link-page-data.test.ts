import assert from 'node:assert/strict'
import test from 'node:test'
import { contractorContact, visibilityByStage, withProjectName, withReportCounts } from '../_lib/link-page-data.js'

test('worker stages include the project title field without changing stage data', () => {
  assert.deepEqual(withProjectName({ project_id: 'p1', stages: [] },'Object name'), {
    project_id: 'p1', project_name: 'Object name', stages: [],
  })
})

test('worker stage payload preserves the company read-only flag', () => {
  assert.deepEqual(withProjectName({ project_id: 'p1', company_read_only: true, stages: [] },'Object name'), {
    project_id: 'p1', project_name: 'Object name', company_read_only: true, stages: [],
  })
})

test('worker link listing reports exact counts and zero for an empty link', () => {
  assert.deepEqual(withReportCounts([{ id: 'link-1' },{ id: 'link-2' }],[{ id: 'link-1', count: 3 }]), [
    { id: 'link-1', report_count: 3 },{ id: 'link-2', report_count: 0 },
  ])
})

test('visibility settings include hidden defaults and keep photo consent separate', () => {
  assert.deepEqual(visibilityByStage([{ id: 'stage-1' },{ id: 'stage-2' }],[
    { project_stage_id: 'stage-1', visible: true, photos_visible: false },
  ]), {
    'stage-1': { visible: true, photos: false },
    'stage-2': { visible: false, photos: false },
  })
})

test('contractor contact contains only an existing name', () => {
  assert.deepEqual(contractorContact({ full_name: '  Owner  ' }), { name: 'Owner' })
  assert.deepEqual(contractorContact(null), { name: null })
})
