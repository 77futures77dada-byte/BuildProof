import { describe, expect, it } from 'vitest'
import { batches, confirmableSmallIds } from './reportReview'
import type { SmallReportRow } from './reportReview'

const row = (p: Partial<SmallReportRow>): SmallReportRow => ({
  id: 'r', project_id: 'p1', reporter_id: 'w1', status: 'accepted',
  previous_confirmed_percent: 30, claimed_percent: 40,
  projects: { review_threshold: 25, status: 'active' }, ...p,
})

describe('confirmableSmallIds (review_stage_reports, migration 014)', () => {
  it('keeps accepted jumps within the threshold, from others, on open objects', () => {
    const rows = [
      row({ id: 'ok' }),
      row({ id: 'edge', claimed_percent: 55 }),
      row({ id: 'big', claimed_percent: 56 }),
      row({ id: 'down', claimed_percent: 10 }),
      row({ id: 'mine', reporter_id: 'me' }),
      row({ id: 'link', reporter_id: null }),
      row({ id: 'pending', status: 'pending' }),
      row({ id: 'done', projects: { review_threshold: 25, status: 'completed' } }),
      row({ id: 'acct', previous_confirmed_percent: null, claimed_percent: null, old_percent: 0, new_percent: 20 }),
    ]
    expect(confirmableSmallIds(rows, 'me')).toEqual(['ok', 'edge', 'down', 'link', 'acct'])
  })
  it('uses each object’s own threshold and the project filter', () => {
    const rows = [row({ id: 'a', claimed_percent: 45, projects: { review_threshold: 10, status: 'active' } }), row({ id: 'b', project_id: 'p2' })]
    expect(confirmableSmallIds(rows, 'me')).toEqual(['b'])
    expect(confirmableSmallIds(rows, 'me', 'p1')).toEqual([])
  })
  it('splits into batches of 100', () => {
    expect(batches(Array.from({ length: 205 }, (_, i) => i)).map((b) => b.length)).toEqual([100, 100, 5])
  })
})
