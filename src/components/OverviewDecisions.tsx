import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { Decision } from '../lib/decisions'
import { formatDate } from '../lib/format'
import { ChevronRightIcon, WarningIcon } from './icons'
import { StatusIcon, buttonClass } from './ui'

/**
 * «Ootab teie otsust» on top of the object overview: what only the owner or the foreman can move on,
 * worst first. The first one carries the page's one yellow button; the rest are plain rows.
 * DOM hook: `[data-block="decisions"]`.
 */
export function OverviewDecisions({ items, projectId }: { items: Decision[]; projectId: string }) {
  const { t } = useTranslation()
  if (!items.length) {
    return (
      <p data-block="decisions" data-decisions="clear" className="m-0 flex items-center gap-2 text-field text-fg">
        <StatusIcon kind="verified" size={24} />{t('overview.decisions.clear')}
      </p>
    )
  }
  const base = `/project/${projectId}`
  const view = (d: Decision): { title: string; note?: string; to: string; action: string } => {
    switch (d.kind) {
      case 'urgent': return {
        title: d.title, to: `${base}/issues?focus=urgent`, action: t('overview.closeUrgent'),
        note: d.due ? `${t('issues.urgent')} · ${t('common.due', { date: formatDate(d.due) })}` : t('issues.urgent'),
      }
      case 'moreUrgent': return { title: t('attention.urgent', { count: d.count }), to: `${base}/issues?focus=urgent`, action: t('overview.closeUrgent') }
      case 'review': return { title: t('attention.review', { count: d.count }), to: `/review?project=${projectId}`, action: t('overview.reviewReports', { total: d.count }) }
      case 'overdue': return { title: t('attention.overdueIssues', { count: d.count }), to: `${base}/issues`, action: t('overview.allIssues') }
      case 'deadline': return { title: t('attention.deadline', { date: formatDate(d.date) }), to: `${base}/stages`, action: t('overview.goToStages') }
    }
  }
  const icon = (d: Decision) => (d.kind === 'review' ? <StatusIcon kind="pending" size={24} /> : <WarningIcon className="text-stale" />)
  const [first, ...rest] = items
  const top = view(first)
  return (
    <section data-block="decisions" aria-labelledby="decisions-title" className="overflow-hidden rounded-card border border-line-strong bg-surface">
      <h2 id="decisions-title" className="m-0 px-4 pt-4 text-h2 font-medium text-fg lg:px-6 lg:pt-5">{t('overview.decisions.title')}</h2>
      <div data-decision={first.kind} className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:px-6 lg:pb-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 shrink-0">{icon(first)}</span>
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-h3 text-fg [overflow-wrap:anywhere]">{top.title}</span>
            {top.note ? <span className="text-body text-muted-strong">{top.note}</span> : null}
          </span>
        </div>
        <Link to={top.to} data-main="" className={buttonClass({ variant: 'primary' }, 'w-full shrink-0 lg:w-auto')}>{top.action}</Link>
      </div>
      {rest.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {rest.map((d, i) => {
            const v = view(d)
            return (
              <li key={`${d.kind}-${i}`} data-decision={d.kind} className="border-t border-line">
                <Link to={v.to} className="flex min-h-14 items-center gap-3 px-4 py-3 text-fg no-underline transition-colors duration-100 hover:bg-surface-2 active:bg-surface-2 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-focus motion-reduce:transition-none lg:px-6">
                  <span className="shrink-0">{icon(d)}</span>
                  <span className="flex min-w-0 flex-1 flex-col lg:flex-row lg:items-baseline lg:gap-4">
                    <span className="text-field [overflow-wrap:anywhere]">{v.title}</span>
                    {v.note ? <span className="text-body text-muted-strong">{v.note}</span> : null}
                  </span>
                  <ChevronRightIcon className="shrink-0" />
                </Link>
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}
