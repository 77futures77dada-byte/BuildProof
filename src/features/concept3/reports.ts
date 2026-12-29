import type { Job } from '../concept2/model'
import { REVIEW_THRESHOLD } from '../landing/demoObjects'

// Demo corrections stay private, including a smaller change to an open claim.
export type Entry = Job & { localURL?: string; prior?: Entry; submitted?: boolean }

export function reportFrom(job: Entry, value: number, picture: string): Entry {
  const pending = job.status === 'pending' || value - job.accepted > REVIEW_THRESHOLD
  return {
    ...job,
    submitted: true,
    prior: job.status === 'pending' ? { ...job, prior: undefined } : undefined,
    localURL: picture || undefined,
    person: 'Mart Sepp',
    date: '18.06.2026 · 15:10',
    percent: value,
    accepted: pending ? job.accepted : value,
    status: pending ? 'pending' : 'work',
  }
}

export function confirm(job: Entry): Entry {
  const reviewed: Entry = { ...job, accepted: job.percent, status: 'confirmed' }
  delete reviewed.prior
  return reviewed
}
