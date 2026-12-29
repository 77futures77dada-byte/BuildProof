import type { IssuePriority } from '../types'
import { isOverdue } from './attention'

/** One thing on an object that waits for the owner or the foreman, worst first (OverviewDecisions). */
export type Decision =
  | { kind: 'urgent'; id: string; title: string; due: string | null }
  | { kind: 'moreUrgent'; count: number }
  | { kind: 'review'; count: number }
  | { kind: 'overdue'; count: number }
  | { kind: 'deadline'; date: string }

export interface DecisionInput {
  issues: { id: string; title: string; priority: IssuePriority; dueDate: string | null }[]
  pendingReviews: number
  deadline: string | null
  overallPercent: number
}

/** Urgent issues named one by one; the rest of them become one line. */
const URGENT_SHOWN = 3

/**
 * Built only from what the overview already loads. Same order as the project list (attention.ts):
 * urgent issues, reports waiting for review, other issues past their date, the object's own deadline.
 */
export function decisionsFor({ issues, pendingReviews, deadline, overallPercent }: DecisionInput, today: string): Decision[] {
  const urgent = issues.filter((i) => i.priority === 'high')
  const overdue = issues.filter((i) => i.priority !== 'high' && isOverdue(i.dueDate, today)).length
  const out: Decision[] = urgent.slice(0, URGENT_SHOWN).map((i) => ({ kind: 'urgent', id: i.id, title: i.title, due: i.dueDate }))
  if (urgent.length > URGENT_SHOWN) out.push({ kind: 'moreUrgent', count: urgent.length - URGENT_SHOWN })
  if (pendingReviews > 0) out.push({ kind: 'review', count: pendingReviews })
  if (overdue > 0) out.push({ kind: 'overdue', count: overdue })
  if (deadline && overallPercent < 100 && isOverdue(deadline, today)) out.push({ kind: 'deadline', date: deadline.slice(0, 10) })
  return out
}
