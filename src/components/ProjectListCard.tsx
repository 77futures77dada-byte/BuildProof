import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { DashboardProject } from '../hooks/useProjects'
import { freshnessView } from '../lib/freshness'
import { formatDate } from '../lib/format'
import { WarningIcon } from './icons'
import { FreshnessChip, ProjectCard } from './ui'

/**
 * Dashboard project card (03 §4.1, review 2026-12): ONE main indicator. Open issues
 * win (a badge that opens the issues, urgent ones first); otherwise the report
 * freshness. Readiness and the rest are secondary grey.
 */
export function ProjectListCard({ project }: { project: DashboardProject }) {
  const { t } = useTranslation()
  const fresh = freshnessView(project, t, { fmt: formatDate })
  const issues = project.activeIssueCount
  const urgent = project.urgentIssueCount
  const active = project.status === 'active'
  const badge = active && issues > 0 ? (
    <Link
      to={`/project/${project.id}/issues${urgent > 0 ? '?focus=urgent' : ''}`}
      data-issue-badge={urgent > 0 ? 'urgent' : 'open'}
      className="inline-flex min-h-12 max-w-full items-center gap-2 rounded-chip border border-l-4 border-line bg-page px-3 py-1 text-field font-medium text-fg no-underline hover:border-line-strong hover:bg-surface-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
      style={{ borderLeftColor: urgent > 0 ? 'var(--stale-ink)' : 'var(--line-strong)' }}
    >
      <WarningIcon aria-hidden className="shrink-0" style={{ color: urgent > 0 ? 'var(--stale-ink)' : undefined }} />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {urgent > 0 ? t('attention.urgent', { count: urgent }) : t('attention.open', { count: issues })}
      </span>
    </Link>
  ) : null
  return (
    <ProjectCard
      to={`/project/${project.id}`}
      layout="row"
      name={project.name}
      subtitle={project.address ?? t('projectCard.noAddress')}
      status={badge ?? <FreshnessChip icon={fresh.icon}>{fresh.label}</FreshnessChip>}
      percent={project.overallPercent}
      meta={badge ? fresh.label : undefined}
    />
  )
}
