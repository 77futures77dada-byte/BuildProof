import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation, useMatch, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../hooks/useAuth'
import { useProject } from '../hooks/useProject'
import { useLastReportAt } from '../hooks/useLastReportAt'
import type { UserRole } from '../types'
import { AppHeader } from './AppHeader'
import { ProjectStatusBadge } from './ProjectStatusBadge'
import { ProjectStatusConfirm } from './ProjectStatusConfirm'
import type { ProjectStatusAction } from './ProjectStatusConfirm'
import { ReadOnlyBanner } from './AccountBanners'
import { refreshAccount, useAccount } from '../hooks/useAccount'
import { Button, Sheet, Skeleton, StatusIcon, Tabs, buttonClass } from './ui'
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

/** 1-based number of the open tab («Лист 2/6»); 1 when nothing matches. */
function sheetIndex(items: TabItem[], pathname: string): number {
  const path = pathname.replace(/\/+$/, '')
  const i = items.findIndex((it) => (it.end ? path === it.to : path === it.to || path.startsWith(`${it.to}/`)))
  return i < 0 ? 1 : i + 1
}

/** One cell of the title block: caption (desktop only, read by screen readers everywhere) + value. */
/**
 * One cell of the stamp. `wrap` (the address, the one flexible column): when the cell is too narrow
 * for label and value side by side (1024 px, long ET labels), the value moves under its label instead
 * of breaking inside words.
 */
function StampCell({ area, label, className, wrap = false, children }: { area: string; label: string; className?: string; wrap?: boolean; children: ReactNode }) {
  return (
    <div className={`flex min-w-0 items-baseline gap-x-2 bg-page px-2 py-1 lg:px-3 ${wrap ? 'flex-wrap' : ''} ${className ?? ''}`} style={{ gridArea: area }}>
      <dt className="sr-only lg:not-sr-only lg:shrink-0 lg:text-meta lg:text-muted-strong">{label}</dt>
      <dd className={`m-0 flex-1 ${wrap ? 'min-w-0 lg:min-w-[10rem]' : 'min-w-0'}`}>{children}</dd>
    </div>
  )
}

/**
 * 03 §2.2 `shell-project`: header, title block («Чертёж»: the stamp of a drawing —
 * Объект | Адрес | Дата | Ответственный | Лист, 1 px lines), tabs by role.
 * Phone: two rows (object · sheet / address · date). Tabs show while the project loads.
 */
export function ProjectLayout() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useAuth()
  const { project, loading, error, reload } = useProject(id)
  const { canWrite } = useAccount()
  // «Статус объекта» (owner): actions sheet → confirm → RPC → result line (persona audit 1.2)
  const [statusMenu, setStatusMenu] = useState(false)
  const [statusAction, setStatusAction] = useState<ProjectStatusAction | null>(null)
  const [statusDone, setStatusDone] = useState<string | null>(null)
  const lastReportAt = useLastReportAt(id)
  const { t } = useTranslation()
  const { pathname } = useLocation()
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
  const sheet = `${sheetIndex(items, pathname)}/${items.length}`
  // The owner is the responsible person; other roles do not load the owner's name here.
  const ownerName = role === 'gc' ? profile?.full_name : null
  const status = project?.status
  const actions: ProjectStatusAction[] = status === 'active' ? ['pause', 'complete']
    : status === 'paused' ? ['resume', 'complete']
    : status === 'completed' ? ['resume'] : []
  const canChangeStatus = role === 'gc' && !!project && canWrite !== false && actions.length > 0
  const statusButton = (extra: string) => (
    <Button variant="secondary" onClick={() => setStatusMenu(true)} className={extra} data-status-entry="">
      {t('project.statusMenu')}
    </Button>
  )

  return (
    <div className="min-h-screen bg-page text-fg">
      <AppHeader>
        <div className="mx-auto flex max-w-[1120px] flex-col gap-2 px-4 pt-2 pb-3 lg:flex-row lg:items-center lg:gap-x-3 lg:pt-0 lg:pb-0">
          {project ? (
            <>
              <dl
                aria-label={t('project.stamp.label')}
                data-stamp=""
                className="m-0 grid min-w-0 flex-1 gap-px border border-line bg-line [grid-template-areas:'o_s''a_d'] grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,max-content)_minmax(10rem,1fr)_auto_auto_auto] lg:[grid-template-areas:'o_a_d_r_s']"
              >
                <StampCell area="o" label={t('project.stamp.object')}>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 lg:flex-nowrap">
                    <h1 title={project.name} className="m-0 min-w-0 text-h1 font-medium lg:text-h3 [overflow-wrap:anywhere]">{project.name}</h1>
                    {project.status !== 'active' ? <ProjectStatusBadge status={project.status} /> : null}
                  </span>
                </StampCell>
                <StampCell area="a" label={t('project.stamp.address')} wrap>
                  <span title={project.address ?? undefined} className="block text-body text-muted-strong lg:text-meta [overflow-wrap:anywhere]">{project.address || '—'}</span>
                </StampCell>
                {/* «Дата» = the last report; no report yet → no date (persona audit 1.6) */}
                {lastReportAt ? (
                  <StampCell area="d" label={t('project.stamp.date')}>
                    <span className="num text-body lg:text-meta">{formatDate(lastReportAt)}</span>
                  </StampCell>
                ) : (
                  <div aria-hidden="true" className="bg-page" style={{ gridArea: 'd' }} />
                )}
                {ownerName ? (
                  <StampCell area="r" label={t('project.stamp.owner')} className="max-lg:hidden">
                    <span className="block text-body lg:text-meta [overflow-wrap:anywhere]">{ownerName}</span>
                  </StampCell>
                ) : (
                  <div aria-hidden="true" className="hidden bg-page lg:block" style={{ gridArea: 'r' }} />
                )}
                <StampCell area="s" label={t('project.stamp.sheet')}>
                  <span className="num text-body lg:text-meta">{sheet}</span>
                </StampCell>
              </dl>
              {canReview || canChangeStatus ? (
                // phone: under the title block; desktop: at the end of the tab row (below)
                <div className="flex flex-wrap gap-3 lg:hidden">
                  {canReview ? (
                    <Link to={`/review?project=${project.id}`} data-review-entry className={buttonClass({ variant: 'secondary' }, 'self-start')}>
                      {t('review.openQueue')}
                    </Link>
                  ) : null}
                  {canChangeStatus ? statusButton('self-start') : null}
                </div>
              ) : null}
            </>
          ) : loading ? (
            <Skeleton variant="header" />
          ) : null}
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
            <p className="m-0 text-field font-medium">{t('overview.loadFailed')}</p>
            <Link to="/dashboard" className={buttonClass({ variant: 'secondary' })}>{t('tariff.toProjects')}</Link>
          </section>
        ) : (
          <Outlet />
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
