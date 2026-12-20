import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { WriteLockNote } from '../components/AccountBanners'
import { useProjectWriteLock } from '../hooks/useWriteLock'
import type { WriteLock } from '../lib/writeLock'
import { useAuth } from '../hooks/useAuth'
import { useIssues } from '../hooks/useIssues'
import type { IssueItem } from '../hooks/useIssues'
import type { IssuePriority, IssueStatus } from '../types'
import { Button, Disclosure, NetBar, Sheet, SkeletonRows } from '../components/ui'
import { ErrorMessage } from '../components/ErrorMessage'
import { IssueForm } from '../components/IssueForm'
import { IssueCard } from '../components/IssueCard'
import { WarningIcon } from '../components/icons'

// Raise an issue: anyone on site. Move it through statuses: gc/foreman only.
// (RLS matches: issues_insert allows worker, issues_update does not.)
const CREATE_ROLES = new Set(['gc', 'foreman', 'worker'])
const MANAGER_ROLES = new Set(['gc', 'foreman'])

const PRIORITY_RANK: Record<IssuePriority, number> = { high: 0, medium: 1, low: 2 }
const ACTIVE_STATUS_RANK: Record<IssueStatus, number> = {
  open: 0,
  in_progress: 1,
  resolved: 2,
}

function byStatusThenPriority(a: IssueItem, b: IssueItem): number {
  const s = ACTIVE_STATUS_RANK[a.status] - ACTIVE_STATUS_RANK[b.status]
  return s !== 0 ? s : PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
}

export function Issues() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useAuth()
  const canCreate = profile ? CREATE_ROLES.has(profile.role) : false
  const canManage = profile ? MANAGER_ROLES.has(profile.role) : false

  const { issues, loading, error, reload, updateStatus } = useIssues(id)
  const lock = useProjectWriteLock()
  // ?focus=urgent: opened from the project list / «что горит» summary
  const [params, setParams] = useSearchParams()

  return (
    <IssuesView
      projectId={id ?? ''}
      issues={issues}
      loading={loading}
      error={error}
      reload={reload}
      updateStatus={updateStatus}
      canCreate={canCreate}
      canManage={canManage}
      lock={lock}
      focusUrgent={params.get('focus') === 'urgent'}
      onShowAll={() => setParams({}, { replace: true })}
    />
  )
}

export function IssuesView({
  projectId,
  issues,
  loading,
  error,
  reload,
  updateStatus,
  canCreate,
  canManage: canManageRole,
  lock = null,
  focusUrgent = false,
  onShowAll,
}: {
  projectId: string
  issues: IssueItem[]
  loading: boolean
  error: string | null
  reload: () => void
  updateStatus: (id: string, status: IssueStatus) => Promise<void>
  canCreate: boolean
  canManage: boolean
  /** Trial over / object paused or completed: nothing can be saved, say so before any tap (R1-9). */
  lock?: WriteLock | null
  /** Show only urgent open issues (when there are any), with a way back to all. */
  focusUrgent?: boolean
  onShowAll?: () => void
}) {
  const { t } = useTranslation()
  const [showForm, setShowForm] = useState(false)
  const canManage = canManageRole && !lock

  const allActive = issues
    .filter((i) => i.status !== 'resolved')
    .sort(byStatusThenPriority)
  // focus only narrows something: there must be urgent issues and others to hide
  const urgentOnly = focusUrgent && allActive.some((i) => i.priority === 'high') && allActive.some((i) => i.priority !== 'high')
  const active = urgentOnly ? allActive.filter((i) => i.priority === 'high') : allActive
  const resolved = issues
    .filter((i) => i.status === 'resolved')
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])

  return (
    <section className="flex flex-col gap-4">
      <NetBar />
      <h2 className="m-0 text-h2 font-medium text-fg">{t('issues.title')}</h2>
      {canCreate ? (
        <>
          <Button variant="primary" block disabled={!!lock} aria-describedby={lock ? 'issues-lock' : undefined} onClick={() => setShowForm(true)} className="sm:w-auto sm:self-start"><WarningIcon />{t('issues.create')}</Button>
          <WriteLockNote lock={lock} id="issues-lock" />
        </>
      ) : null}

      {loading ? (
        <SkeletonRows label={t('issues.loading')} />
      ) : error ? (
        <ErrorMessage message={error} onRetry={reload} />
      ) : issues.length === 0 ? (
        <p className="m-0 rounded-card border border-dashed border-line p-5 text-body text-fg">
          {canCreate ? t('issues.empty') : t('issues.noActive')}
        </p>
      ) : (
        <>
          {urgentOnly ? (
            <div data-issues-focus="urgent" className="flex flex-wrap items-center gap-3">
              <p className="m-0 text-field font-medium text-fg">{t('attention.focusUrgent')}</p>
              {onShowAll ? <Button variant="secondary" onClick={onShowAll}>{t('attention.showAll', { total: allActive.length })}</Button> : null}
            </div>
          ) : null}
          {active.length > 0 ? (
            <ul className="m-0 flex flex-col gap-4 p-0">
              {active.map((issue) => (
                <IssueCard key={issue.id} issue={issue} canManage={canManage} onUpdateStatus={updateStatus} />
              ))}
            </ul>
          ) : (
            <p className="m-0 text-body text-fg">{t('issues.noActive')}</p>
          )}
          {resolved.length > 0 ? (
            <Disclosure label={t('issues.resolved', { count: resolved.length })}>
              <ul className="m-0 flex flex-col gap-4 p-0">
                {resolved.map((issue) => (
                  <IssueCard key={issue.id} issue={issue} canManage={canManage} onUpdateStatus={updateStatus} />
                ))}
              </ul>
            </Disclosure>
          ) : null}
        </>
      )}

      <Sheet open={canCreate && !lock && showForm} onClose={() => setShowForm(false)} title={t('issues.formHeading')} history name="issue-form">
        {projectId ? (
          <IssueForm projectId={projectId} onCancel={() => setShowForm(false)} onCreated={() => { setShowForm(false); reload() }} />
        ) : null}
      </Sheet>
    </section>
  )
}
