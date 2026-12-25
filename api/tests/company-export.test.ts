import assert from 'node:assert/strict'
import test from 'node:test'
import { collectExportPhotoPaths, exportCsv } from '../company-export.js'

test('company export signs only photo paths scoped to their containing object', () => {
  const paths = collectExportPhotoPaths({
    projects: [{
      project: { id: 'a1000000-0000-4000-8000-000000000001' },
      photos: [
        { storage_path: 'a1000000-0000-4000-8000-000000000001/photo.jpg' },
        { storage_path: 'b1000000-0000-4000-8000-000000000002/private.jpg' },
      ],
    }],
  })
  assert.deepEqual([...paths], ['a1000000-0000-4000-8000-000000000001/photo.jpg'])
})

test('flat CSV is Excel readable and neutralizes spreadsheet formulas', () => {
  const csv = exportCsv({ projects: [{
    project: { id: 'p', name: '=BAD()' },
    stages: [{ id: 's', stage_name: 'Roof', progress_percent: 50 }],
    reports: [{ report: { project_stage_id: 's', created_at: '2026-12-01', new_percent: 60, status: 'pending', author_name: 'Mart' },
      photos: [{ url: 'https://signed.test/p' }] }],
  }] })
  assert.ok(csv.startsWith('\uFEFFrecord_type,project,stage,date,percent,status,author,photo_count,photo_urls'))
  assert.ok(csv.includes("'=BAD()"))
  assert.ok(csv.includes('"Roof","2026-12-01","60","pending","Mart","1","https://signed.test/p"'))
})
