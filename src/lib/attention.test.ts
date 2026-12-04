import { describe, expect, it } from 'vitest'
import { attentionItems, isOverdue, isoDay } from './attention'
import type { AttentionInput } from './attention'

const TODAY = '2026-12-03'
const p = (over: Partial<AttentionInput>): AttentionInput => ({
  id: 'p', name: 'P', status: 'active', deadline: null, overallPercent: 40,
  activeIssueCount: 0, urgentIssueCount: 0, overdueIssueCount: 0, overdueTaskCount: 0, ...over,
})

describe('attentionItems', () => {
  it('nothing to do → empty list («Всё в порядке»)', () => {
    expect(attentionItems([p({}), p({ id: 'q' })], TODAY)).toEqual([])
  })

  it('urgent issues lead to the issues page focused on urgent ones', () => {
    const [item] = attentionItems([p({ id: 'a', activeIssueCount: 3, urgentIssueCount: 1, overdueIssueCount: 2 })], TODAY)
    expect(item).toMatchObject({ kind: 'urgent', count: 1, to: '/project/a/issues?focus=urgent' })
  })

  it('one issues line per project: urgent > past due > open', () => {
    expect(attentionItems([p({ activeIssueCount: 2, overdueIssueCount: 1 })], TODAY).map((i) => i.kind)).toEqual(['overdueIssues'])
    expect(attentionItems([p({ activeIssueCount: 2 })], TODAY).map((i) => [i.kind, i.count])).toEqual([['issues', 2]])
  })

  it('overdue tasks and a passed deadline are their own lines, worst first', () => {
    const items = attentionItems([
      p({ id: 'a', name: 'A', activeIssueCount: 1 }),
      p({ id: 'b', name: 'B', deadline: '2026-12-01', overdueTaskCount: 2 }),
      p({ id: 'c', name: 'C', urgentIssueCount: 1, activeIssueCount: 1 }),
    ], TODAY)
    expect(items.map((i) => `${i.kind}:${i.projectId}`)).toEqual(['urgent:c', 'overdueTasks:b', 'deadline:b', 'issues:a'])
    expect(items[1].to).toBe('/project/b/tasks')
    expect(items[2]).toMatchObject({ to: '/project/b/stages', date: '2026-12-01' })
  })

  it('a finished or not yet due deadline is not a problem', () => {
    expect(attentionItems([p({ deadline: '2026-12-01', overallPercent: 100 })], TODAY)).toEqual([])
    expect(attentionItems([p({ deadline: TODAY })], TODAY)).toEqual([])
  })

  it('paused and completed projects stay out', () => {
    expect(attentionItems([p({ status: 'paused', urgentIssueCount: 1 }), p({ status: 'completed', activeIssueCount: 1 })], TODAY)).toEqual([])
  })
})

describe('isOverdue / isoDay', () => {
  it('due today is on time, yesterday is overdue, no date never is', () => {
    expect(isOverdue('2026-12-03', TODAY)).toBe(false)
    expect(isOverdue('2026-12-02', TODAY)).toBe(true)
    expect(isOverdue(null, TODAY)).toBe(false)
  })
  it('isoDay uses the local calendar day', () => {
    expect(isoDay(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
  })
})
