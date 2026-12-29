import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { AttentionItem } from '../lib/attention'
import { formatDate } from '../lib/format'
import { ChevronRightIcon, WarningIcon } from './icons'
import { StatusIcon } from './ui'

export function attentionReason(item: AttentionItem, t: TFunction): string {
  switch (item.kind) {
    case 'urgent': return t('attention.urgent', { count: item.count })
    case 'overdueIssues': return t('attention.overdueIssues', { count: item.count })
    case 'overdueTasks': return t('attention.overdueTasks', { count: item.count })
    case 'deadline': return t('attention.deadline', { date: formatDate(item.date) })
    case 'issues': return t('attention.open', { count: item.count })
  }
}

/** Reports waiting for review on the visible objects (R1-16); one object → its name and a pre-filtered queue. */
export interface PendingReviewLine { total: number; projectId: string | null; projectName: string | null }

/**
 * «Что горит» on top of the project list (review 2026-12, variant B): one line per
 * problem, worst first, each a link straight to it. Reports waiting for review come
 * first (QA 2027-01 R1-16): they block the client's percent. Nothing to do → one calm line.
 */
export function AttentionSummary({ items, review = null }: { items: AttentionItem[]; review?: PendingReviewLine | null }) {
  const { t } = useTranslation()
  const waiting = review && review.total > 0 ? review : null
  if (items.length === 0 && !waiting) {
    return (
      <p data-attention="clear" className="m-0 flex items-center gap-2 text-field font-medium text-fg">
        <StatusIcon kind="verified" />{t('attention.allClear')}
      </p>
    )
  }
  return (
    <section data-attention="list" aria-labelledby="attention-title" className="flex flex-col gap-3">
      <h2 id="attention-title" className="m-0 text-h2 font-medium text-fg">{t('attention.title')}</h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {waiting ? (
          <li>
            <Link
              to={waiting.projectId ? `/review?project=${waiting.projectId}` : '/review'}
              data-attention-item="review"
              className="flex min-h-14 items-center gap-3 rounded-card border border-l-4 border-line bg-surface px-4 py-2 text-fg no-underline hover:border-line-strong hover:bg-surface-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
              style={{ borderLeftColor: 'var(--stale-ink)' }}
            >
              <StatusIcon kind="pending" className="shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5 lg:flex-row lg:items-baseline lg:gap-3">
                <span className="text-field font-medium [overflow-wrap:anywhere]">{t('attention.review', { count: waiting.total })}</span>
                {waiting.projectName ? <span className="text-body text-muted-strong [overflow-wrap:anywhere]">{waiting.projectName}</span> : null}
              </span>
              <ChevronRightIcon aria-hidden className="shrink-0" />
            </Link>
          </li>
        ) : null}
        {items.map((item) => {
          const hot = item.kind !== 'issues'
          return (
            <li key={`${item.kind}-${item.projectId}`}>
              <Link
                to={item.to}
                data-attention-item={item.kind}
                className="flex min-h-14 items-center gap-3 rounded-card border border-l-4 border-line bg-surface px-4 py-2 text-fg no-underline hover:border-line-strong hover:bg-surface-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
                style={{ borderLeftColor: hot ? 'var(--stale-ink)' : 'var(--line-strong)' }}
              >
                <WarningIcon aria-hidden className="shrink-0" style={{ color: hot ? 'var(--stale-ink)' : undefined }} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 lg:flex-row lg:items-baseline lg:gap-3">
                  <span className="text-field font-medium [overflow-wrap:anywhere]">{attentionReason(item, t)}</span>
                  <span className="text-body text-muted-strong [overflow-wrap:anywhere]">{item.projectName}</span>
                </span>
                <ChevronRightIcon aria-hidden className="shrink-0" />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
