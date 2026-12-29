import { attentionItems, isoDay } from '../lib/attention'
import { attentionReason } from './AttentionSummary'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { DashboardProject } from '../hooks/useProjects'
import { freshnessView } from '../lib/freshness'
import { formatDate } from '../lib/format'
import { WarningIcon } from './icons'
import { FreshnessChip, ProjectCard } from './ui'

/** Same priority, text and destination as the project summary. */
export function ProjectListCard({ project }: { project: DashboardProject }) {
  const { t } = useTranslation()
  const fresh = freshnessView(project, t, { fmt: formatDate })
  const [first] = attentionItems([project], isoDay(new Date()))
  const urgent = first?.kind === 'urgent'
  const badge = first ? (
    <Link
      to={first.to}
      data-issue-badge={urgent ? 'urgent' : first.kind === 'issues' ? 'open' : first.kind}
      className="inline-flex min-h-12 max-w-full items-center gap-2 rounded-chip border border-l-4 border-line bg-page px-3 py-1 text-field font-medium text-fg no-underline hover:border-line-strong hover:bg-surface-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
      style={{ borderLeftColor: urgent ? 'var(--stale-ink)' : 'var(--line-strong)' }}
    >
      <WarningIcon aria-hidden className="shrink-0" style={{ color: urgent ? 'var(--stale-ink)' : undefined }} />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {attentionReason(first, t)}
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
      meta={badge && (project.lastMarkAt || project.lastWorkerReportAt) ? fresh.label : undefined}
    />
  )
}
