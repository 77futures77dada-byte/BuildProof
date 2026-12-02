/**
 * K15 flag (03 §0.2 `k15-on` / `k15-off`): report statuses and the review
 * queue `/review`. Default on: the DB contract is deployed (migrations 006/007:
 * `stage_reports.status`, `review_stage_report` for owner and foreman).
 * `VITE_REPORT_REVIEW=false` turns it off.
 */
export function isReportReviewOn(env: Record<string, unknown> = import.meta.env): boolean {
  return env.VITE_REPORT_REVIEW !== 'false'
}

/** Undo window of a confirmation in the queue (brief §2.3 П1). */
export const UNDO_WINDOW_MS = 7000

/**
 * «было X%, заявлено Y%» of a pending report. Worker-link reports carry
 * `previous_confirmed_percent` / `claimed_percent`; account reports only
 * `old_percent` / `new_percent` (submit_stage_report leaves the first pair null).
 */
export function queuePercents(r: {
  old_percent?: number | null
  new_percent?: number | null
  previous_confirmed_percent?: number | null
  claimed_percent?: number | null
}): { from: number; to: number } {
  return {
    from: r.previous_confirmed_percent ?? r.old_percent ?? 0,
    to: r.claimed_percent ?? r.new_percent ?? 0,
  }
}

/** A row of `stage_reports` read for «Подтвердить все мелкие». */
export interface SmallReportRow {
  id: string
  project_id: string
  reporter_id: string | null
  status: string
  old_percent?: number | null
  new_percent?: number | null
  previous_confirmed_percent?: number | null
  claimed_percent?: number | null
  projects: { review_threshold: number | null; status: string } | null
}

/**
 * Ids `review_stage_reports` will accept (migration 014): `accepted`, not my own,
 * a jump within the object's review threshold, object not completed. Anything
 * else makes the whole batch fail, so it is filtered out here.
 */
export function confirmableSmallIds(rows: SmallReportRow[], myId: string | null, projectId: string | null = null): string[] {
  return rows.filter((r) => {
    if (r.status !== 'accepted' || !r.projects || r.projects.status === 'completed') return false
    if (projectId && r.project_id !== projectId) return false
    if (r.reporter_id !== null && r.reporter_id === myId) return false
    const { from, to } = queuePercents(r)
    return Math.abs(to - from) <= (r.projects.review_threshold ?? 25)
  }).map((r) => r.id)
}

/** The RPC takes at most 100 ids per call. */
export function batches<T>(items: T[], size = 100): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}
