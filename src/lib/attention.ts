/**
 * «Что горит» summary on top of the project list (review 2026-12, variant B).
 * Built only from what the list already loads: open issues (urgent / past their
 * due date), overdue tasks and a project deadline that passed before 100 %.
 * Stages carry no deadline of their own, so overdue work is told by its tasks.
 */

export type AttentionKind = 'urgent' | 'overdueTasks' | 'deadline' | 'overdueIssues' | 'issues'

export interface AttentionInput {
  id: string
  name: string
  status: string
  deadline: string | null
  overallPercent: number
  activeIssueCount: number
  urgentIssueCount: number
  overdueIssueCount: number
  overdueTaskCount: number
}

export interface AttentionItem {
  kind: AttentionKind
  projectId: string
  projectName: string
  /** Issues / tasks behind the item; 0 for `deadline`. */
  count: number
  /** Where the problem is: the issues list (urgent first), the tasks, the stages. */
  to: string
  /** `deadline` only: the passed date (ISO). */
  date?: string
}

const RANK: Record<AttentionKind, number> = { urgent: 0, overdueTasks: 1, deadline: 2, overdueIssues: 3, issues: 4 }

/** Local calendar day as yyyy-mm-dd: due dates are plain dates, not timestamps. */
export function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** A due date counts as overdue from the day after it (due today is still on time). */
export const isOverdue = (due: string | null | undefined, today: string) => Boolean(due) && due!.slice(0, 10) < today

/**
 * One line per problem, worst first. Only active projects: a paused or completed
 * one has nobody on site to act. Per project the issues give one line at most:
 * urgent ones if any (the issues page opens on them), else past-due ones, else
 * the open count.
 */
export function attentionItems(projects: AttentionInput[], today: string): AttentionItem[] {
  const items: AttentionItem[] = []
  for (const p of projects) {
    if (p.status !== 'active') continue
    const base = { projectId: p.id, projectName: p.name }
    const issues = `/project/${p.id}/issues`
    if (p.urgentIssueCount > 0) items.push({ ...base, kind: 'urgent', count: p.urgentIssueCount, to: `${issues}?focus=urgent` })
    else if (p.overdueIssueCount > 0) items.push({ ...base, kind: 'overdueIssues', count: p.overdueIssueCount, to: issues })
    else if (p.activeIssueCount > 0) items.push({ ...base, kind: 'issues', count: p.activeIssueCount, to: issues })
    if (p.overdueTaskCount > 0) items.push({ ...base, kind: 'overdueTasks', count: p.overdueTaskCount, to: `/project/${p.id}/tasks` })
    if (p.overallPercent < 100 && isOverdue(p.deadline, today)) {
      items.push({ ...base, kind: 'deadline', count: 0, to: `/project/${p.id}/stages`, date: p.deadline!.slice(0, 10) })
    }
  }
  return items.sort((a, b) => RANK[a.kind] - RANK[b.kind] || b.count - a.count || a.projectName.localeCompare(b.projectName))
}
