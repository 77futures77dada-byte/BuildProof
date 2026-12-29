import { describe, expect, it } from 'vitest'
import { decisionsFor } from './decisions'

const issue = (id: string, priority: 'low' | 'medium' | 'high', dueDate: string | null = null) => ({ id, title: `t-${id}`, priority, dueDate })
const base = { issues: [], pendingReviews: 0, deadline: null, overallPercent: 40 }

describe('decisionsFor', () => {
  it('is empty when nothing waits', () => {
    expect(decisionsFor({ ...base, issues: [issue('a', 'low', '2027-01-05')], deadline: '2027-02-01' }, '2027-01-05')).toEqual([])
  })
  it('puts urgent issues first, then reviews, overdue issues and the deadline', () => {
    const got = decisionsFor({ issues: [issue('a', 'high'), issue('b', 'low', '2027-01-01')], pendingReviews: 2, deadline: '2027-01-02', overallPercent: 40 }, '2027-01-05')
    expect(got.map((d) => d.kind)).toEqual(['urgent', 'review', 'overdue', 'deadline'])
  })
  it('names three urgent issues and counts the rest', () => {
    const got = decisionsFor({ ...base, issues: ['a', 'b', 'c', 'd', 'e'].map((x) => issue(x, 'high')) }, '2027-01-05')
    expect(got).toHaveLength(4)
    expect(got[3]).toEqual({ kind: 'moreUrgent', count: 2 })
  })
  it('does not count an urgent issue twice when it is overdue, and ignores the deadline of a finished object', () => {
    const got = decisionsFor({ ...base, issues: [issue('a', 'high', '2026-12-01')], deadline: '2026-12-01', overallPercent: 100 }, '2027-01-05')
    expect(got.map((d) => d.kind)).toEqual(['urgent'])
  })
})
