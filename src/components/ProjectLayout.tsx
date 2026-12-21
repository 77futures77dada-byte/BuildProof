import { useState } from 'react'
import { Link, Navigate, Outlet, useMatch, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../hooks/useAuth'
import { useProject } from '../hooks/useProject'
import { useLastReportAt } from '../hooks/useLastReportAt'
import type { UserRole } from '../types'
import { AppHeader, PhoneMenu } from './AppHeader'
import { ProjectStatusBadge } from './ProjectStatusBadge'
import { ProjectStatusConfirm } from './ProjectStatusConfirm'
import type { ProjectStatusAction } from './ProjectStatusConfirm'
import { ReadOnlyBanner } from './AccountBanners'
import type { ProjectOutletContext } from '../hooks/useWriteLock'
import { refreshAccount, useAccount } from '../hooks/useAccount'
import { Button, Sheet, Skeleton, StatusIcon, Tabs, buttonClass } from './ui'
import { ChevronLeftIcon } from './icons'
import type { TabItem } from './ui'
import { isReportReviewOn } from '../lib/reportReview'
import { formatDate } from '../lib/format'

interface Tab {
  to: string
  labelKey: string
  end: boolean
}

const MANAGER_TABS: Tab[] = [
  { to: '', labelKey: 'nav.overview', end: true },
  { to: 'stages', labelKey: 'nav.stages', end: false },
  { to: 'photos', labelKey: 'nav.photos', end: false },
  { to: 'tasks', labelKey: 'nav.tasks', end: false },
  { to: 'issues', labelKey: 'nav.issues', end: false },
]

// «Люди» keeps the /settings route (brief §2.3 В2); gc only.
const PEOPLE_TAB: Tab = { to: 'settings', labelKey: 'nav.people', end: false }
// «Ссылки»: worker / client links and what the client sees; gc only (owner-only API).
const LINKS_TAB: Tab = { to: 'links', labelKey: 'nav.links', end: false }

// Workers get a short, action-first strip: their day, then where they report.
const WORKER_TABS: Tab[] = [
  { to: 'today', labelKey: 'nav.today', end: false },
  { to: 'stages', labelKey: 'nav.stages', end: false },
  { to: 'photos', labelKey: 'nav.photos', end: false },
  { to: 'issues', labelKey: 'nav.issues', end: false },
]

function tabsFor(role: UserRole | undefined): Tab[] {
  if (role === 'worker') return WORKER_TABS
  if (role === 'gc') return [...MANAGER_TABS, PEOPLE_TAB, LINKS_TAB]
  return MANAGER_TABS
}

/**
 * 03 §2.2 `shell-project`: header, title, tabs by role. Review 2026-12: no drawing stamp
 * (no «Leht 1/7», no 1 px grid) — the name, then address and the last report in grey.
 * Phone (390 × 844): back · title · «Menüü» in one block above the tabs, ≤ 220 px with the
 * tabs; the app row, the review queue and the object status live in the menu sheet.
 * Tabs show while the project loads.
 */
export function ProjectLayout() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useAuth()
  const { project, loading, error, notFound, reload } = useProject(id)
  const { canWrite } = useAccount()
  // «Статус объекта» (owner): actions sheet → confirm → RPC → result line (persona audit 1.2)
  const [statusMenu, setStatusMenu] = useState(false)
  const [statusAction, setStatusAction] = useState<ProjectStatusAction | null>(null)
  const [statusDone, setStatusDone] = useState<string | null>(null)
  const lastReportAt = useLastReportAt(id)
  const { t } = useTranslation()
  const onPeople = useMatch('/project/:id/settings') !== null
  const onLinks = useMatch('/project/:id/links') !== null

  const role = profile?.role
  // Only the owner ever reaches «Люди» (03 §1): a direct visit goes to the overview.
  if ((onPeople || onLinks) && profile && role !== 'gc') return <Navigate to={`/project/${id}`} replace />

  const isWorker = role === 'worker'
  // K15 queue is cross-project (/review); owner and foreman enter it pre-filtered to this object.
  const canReview = isReportReviewOn() && (role === 'gc' || role === 'foreman')
  const items: TabItem[] = tabsFor(role).map((tab) => ({
    key: tab.to || 'overview',
    label: t(tab.labelKey),
    to: tab.to ? `/project/${id}/${tab.to}` : `/project/${id}`,
    end: tab.end,
  }))
  const status = project?.status
  const actions: ProjectStatusAction[] = status === 'active' ? ['pause', 'complete']
    : status === 'paused' ? ['resume', 'complete']
    : status === 'completed' ? ['resume'] : []
  const canChangeStatus = role === 'gc' && !!project && canWrite !== false && actions.length > 0
  const statusButton = (extra: string) => (
    <Button variant="secondary" onClick={() => setStatusMenu(true)} className={extra} data-status-entry="" data-close-menu="">
      {t('project.statusMenu')}
    </Button>
  )

  return (
    <div className="min-h-screen bg-page text-fg">
      <AppHeader compactPhone>
        <div className="mx-auto flex max-w-[1120px] items-start gap-2 px-2 pt-2 pb-1 lg:items-center lg:gap-x-3 lg:px-4 lg:py-2">
          <Link
            to="/dashboard"
            aria-label={t('tariff.toProjects')}
            className="inline-flex size-12 shrink-0 items-center justify-center rounded-control text-fg focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus lg:hidden"
          >
            <ChevronLeftIcon aria-hidden />
          </Link>
          {project ? (
            <div data-stamp="" className="flex min-w-0 flex-1 flex-col gap-0.5 py-1 lg:flex-row lg:flex-wrap lg:items-baseline lg:gap-x-4 lg:py-0">
              <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                <h1 title={project.name} className="m-0 min-w-0 text-h2 font-medium leading-tight lg:text-h3 [overflow-wrap:anywhere]">{project.name}</h1>
                {project.status !== 'active' ? <ProjectStatusBadge status={project.status} /> : null}
              </span>
              {/* phone: address and last report on their own lines, no «·» left hanging at a line end (QA R1-39, 08-5);
                  desktop: one line with «·» between */}
              <p className="m-0 text-body text-muted-strong [overflow-wrap:anywhere]">
                {project.address ? <span className="block lg:inline">{project.address}</span> : null}
                {project.address && lastReportAt ? <span className="max-lg:hidden"> · </span> : null}
                {/* the last report; no report yet → no date (persona audit 1.6) */}
                {lastReportAt ? <span className="block lg:inline">{t('project.lastReportLabel')} <span className="num">{formatDate(lastReportAt)}</span></span> : null}
              </p>
            </div>
          ) : loading ? (
            <Skeleton variant="header" />
          ) : <div className="flex-1" />}
          <div className="shrink-0 pt-0 lg:hidden">
            <PhoneMenu
              actions={project && (canReview || canChangeStatus) ? (
                <>
                  {canReview ? (
                    <Link to={`/review?project=${project.id}`} data-review-entry className={buttonClass({ variant: 'secondary', block: true })}>
                      {t('review.openQueue')}
                    </Link>
                  ) : null}
                  {canChangeStatus ? statusButton('w-full') : null}
                </>
              ) : undefined}
            />
          </div>
        </div>
        {/* 1024–1279 px: tabs and the two buttons do not fit one row — the tabs keep the whole row
            (never cut), the buttons go under them; one row from 1280 px */}
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center gap-x-3 px-2 lg:pr-4">
          <Tabs items={items} label={project?.name ?? t('nav.overview')} variant={isWorker ? 'worker' : 'owner'} className="min-w-0 flex-1 basis-full border-b-0 xl:basis-0" />
          {(canReview || canChangeStatus) && project ? (
            <div className="flex shrink-0 gap-3 max-lg:hidden max-xl:ml-auto max-xl:pb-2">
              {canReview ? (
                <Link to={`/review?project=${project.id}`} data-review-entry className={buttonClass({ variant: 'secondary' }, 'shrink-0')}>
                  {t('review.openQueue')}
                </Link>
              ) : null}
              {canChangeStatus ? statusButton('shrink-0') : null}
            </div>
          ) : null}
        </div>
      </AppHeader>
      <main className="mx-auto flex max-w-[1120px] flex-col gap-4 px-4 py-6 lg:py-4">
        <ReadOnlyBanner />
        {statusDone ? (
          <p role="status" data-status-done className="m-0 flex items-start gap-2 rounded-card border border-line bg-surface p-4 text-field font-medium">
            <StatusIcon kind="sent" className="mt-0.5" />{statusDone}
          </p>
        ) : null}
        {project && project.status !== 'active' ? (
          // completed / paused: say what it means for reports (persona audit 1.2, 5.5)
          <p data-project-state={project.status} className="m-0 flex items-start gap-2 rounded-card border border-line bg-surface p-4 text-field font-medium">
            <StatusIcon kind="paused" className="mt-0.5" />{t(project.status === 'completed' ? 'project.completedBanner' : 'project.pausedBanner')}
          </p>
        ) : null}
        {!loading && error ? (
          <section role="alert" className="flex flex-col items-start gap-3 rounded-card border border-stale bg-page p-5">
            <p className="m-0 text-field font-medium" data-project-error={notFound ? 'not-found' : 'load'}>{t(notFound ? 'overview.notFound' : 'overview.loadFailed')}</p>
            <div className="flex flex-wrap gap-3">
              {notFound ? null : <Button variant="primary" onClick={reload}>{t('common.retry')}</Button>}
              <Link to="/dashboard" className={buttonClass({ variant: 'secondary' })}>{t('tariff.toProjects')}</Link>
            </div>
          </section>
        ) : (
          <Outlet context={{ projectStatus: project?.status ?? null } satisfies ProjectOutletContext} />
        )}
      </main>
      {project && role === 'gc' ? (
        <>
          <Sheet open={statusMenu} name="project-status" onClose={() => setStatusMenu(false)} title={t('project.statusMenu')}>
            <div className="flex flex-col gap-3">
              <p className="m-0 text-body">{t(`project.statusNow.${project.status}`)}</p>
              {actions.map((a) => (
                <Button key={a} variant={a === 'complete' ? 'danger' : 'secondary'} block
                  onClick={() => { setStatusMenu(false); setStatusDone(null); setStatusAction(a) }}>
                  {t(`project.${a}`)}
                </Button>
              ))}
            </div>
          </Sheet>
          <ProjectStatusConfirm
            projectId={project.id}
            action={statusAction}
            onClose={() => setStatusAction(null)}
            onDone={(next, changed) => {
              setStatusDone(t(changed ? `project.statusDone.${next}` : 'project.statusUnchanged'))
              reload()
              // billing and the active-object count changed
              if (profile) void refreshAccount(profile.id, true)
            }}
          />
        </>
      ) : null}
    </div>
  )
}
