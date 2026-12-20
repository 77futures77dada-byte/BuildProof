/**
 * Why a change cannot be saved right now, known before anyone taps
 * (owner decision 2, QA 2027-01 R1-9): the trial is over (the firm is
 * read-only), or the object is paused / completed. The server refuses every
 * such write anyway (migrations 011, 014); the UI says so in advance instead
 * of failing after the tap.
 */
export type WriteLock = 'read_only' | 'paused' | 'completed'

/** Lock for one object: the firm state wins over the object state. `canWrite` null = unknown = no lock. */
export function writeLockOf(canWrite: boolean | null, projectStatus?: string | null): WriteLock | null {
  if (canWrite === false) return 'read_only'
  if (projectStatus === 'paused' || projectStatus === 'completed') return projectStatus
  return null
}

/** i18n key of the one-line reason shown next to a disabled action. */
export function writeLockKey(lock: WriteLock): string {
  return `account.lock.${lock}`
}

/** Server codes of the review RPC (migrations 007, 011, 014) the review screen explains in words. */
export type ReviewFailure = 'read_only' | 'paused' | 'completed' | 'not_reviewable' | 'auth' | 'network' | 'other'

/** Review RPC answer (status + body text, or a thrown fetch error) → what to tell the reviewer. */
export function reviewFailureOf(status: number | null, body: string): ReviewFailure {
  if (status === null) return 'network'
  if (body.includes('company_read_only')) return 'read_only'
  if (body.includes('project_paused')) return 'paused'
  if (body.includes('project_completed')) return 'completed'
  if (body.includes('report_not_reviewable')) return 'not_reviewable'
  if (status === 401 || body.includes('JWT expired')) return 'auth'
  return 'other'
}

/** Thrown by the review call: carries the reason, never the token. */
export class ReviewError extends Error {
  readonly failure: ReviewFailure
  constructor(failure: ReviewFailure) {
    super(`review_${failure}`)
    this.failure = failure
  }
}

/** Reason of any thrown value from the review call. */
export function reviewFailureFrom(err: unknown): ReviewFailure {
  return err instanceof ReviewError ? err.failure : 'network'
}
