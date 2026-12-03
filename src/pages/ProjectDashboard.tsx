import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { breakHint, stageLabel } from '../i18n/stageLabel'
import { intlTag } from '../i18n'
import { useAuth } from '../hooks/useAuth'
import { useProjectOverview } from '../hooks/useProjectOverview'
import type { ActiveIssue, FeedEntry, OverviewPhoto, ProjectOverview, StageProgress } from '../hooks/useProjectOverview'
import { useProjectAccessSettings } from '../hooks/useProjectAccessSettings'
import type { AccessRow } from '../hooks/useProjectAccessSettings'
import type { UserRole } from '../types'
import { formatDate, formatDateTimeSmart, formatDayMonth, toErrorMessage } from '../lib/format'
import { daysSince, freshnessView, isGateOpen, lastActivityAt, STALE_DAYS } from '../lib/freshness'
import { updateStageProgress } from '../lib/stages'
import { issueBorder } from '../lib/issues'
import { Button, Disclosure, FreshnessChip, LG_QUERY, MonoNums, ProgressBar, Sheet, Skeleton, StageRow, buttonClass, useMediaQuery } from '../components/ui'
import { ErrorMessage } from '../components/ErrorMessage'
import { Modal } from '../components/Modal'
import { PhotoUploadForm } from '../components/PhotoUploadForm'
import { TaskForm } from '../components/TaskForm'
import { IssueForm } from '../components/IssueForm'
import { StageActionButtons } from '../components/StageActionButtons'
import type { StageActionCapabilities, StageActionKind } from '../components/StageActionButtons'
import { StageProgressControl } from '../components/StageProgressControl'
import { HouseModelBlock } from '../features/house3d/HouseModelBlock'
import { stageColor } from '../features/house3d/palette'
import { stagesToParts } from '../features/house3d/stagesToParts'
import { UrgentBadge } from '../components/UrgentBadge'
import { PlusIcon } from '../components/icons'

function capabilitiesFor(role: UserRole | undefined): StageActionCapabilities {
  const manager = role === 'gc' || role === 'foreman'
  return {
    // Owner/foreman mark without a photo (brief §2.3 В1); everyone on site adds
    // a photo or raises a problem; only gc/foreman create tasks.
    mark: manager,
    photo: manager || role === 'worker',
    task: manager,
    issue: manager || role === 'worker',
  }
}

export function ProjectDashboard() {
  const { id } = useParams<{ id: string }>()
  const { profile, user } = useAuth()
  const { data, loading, error, reload } = useProjectOverview(id)
  const { t } = useTranslation()

  if (loading && !data) {
    return (
      <div role="status" aria-label={t('overview.loading')} className="flex flex-col gap-4">
        <Skeleton variant="card" />
        <Skeleton variant="row" />
        <Skeleton variant="row" />
        <Skeleton variant="row" />
      </div>
    )
  }

  if (error || !data) {
    return <ErrorMessage message={error ?? t('overview.loadFailed')} onRetry={reload} />
  }

  return (
    <ProjectDashboardView
      data={data}
      projectId={id ?? ''}
      role={profile?.role}
      userId={user?.id}
      companyId={profile?.company_id ?? undefined}
      onChanged={reload}
    />
  )
}

type MainAction =
  | { kind: 'mark'; label: string }
  | { kind: 'link'; label: string; to: string }
  | { kind: 'none' }

interface StageAction {
  kind: Exclude<StageActionKind, 'mark'>
  stageId: string
  stageName: string
}

function Section({ title, children, more, dense = false }: { title: string; children: ReactNode; more?: ReactNode; dense?: boolean }) {
  if (dense) {
    // desktop card of the bottom row: small title with its «Все …» link on the same line
    return (
      <section className="flex h-[152px] min-w-0 flex-col gap-1 rounded-card border border-line bg-surface p-3">
        <div className="flex min-h-10 shrink-0 items-center justify-between gap-2">
          <h2 className="m-0 text-field font-medium text-fg">{title}</h2>
          {more}
        </div>
        {/* scrolls inside: focusable region so the keyboard can scroll it too */}
        <div role="region" aria-label={title} tabIndex={0} className="min-h-0 flex-1 overflow-y-auto rounded-control focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus">{children}</div>
      </section>
    )
  }
  return (
    <section className="flex flex-col gap-3">
      <h2 className="m-0 text-h2 font-medium text-fg">{title}</h2>
      {children}
      {more}
    </section>
  )
}

export function ProjectDashboardView({
  data,
  projectId,
  role,
  userId,
  companyId,
  onChanged,
}: {
  data: ProjectOverview
  projectId: string
  role?: UserRole
  userId?: string
  companyId?: string
  onChanged?: () => void
}) {
  const { t } = useTranslation()
  const { project, overallPercent, stages, photos, activeIssues, feed } = data
  const isGc = role === 'gc'
  const isManager = isGc || role === 'foreman'
  const gateOpen = isGateOpen()

  // People of the company and who is on this project (owner/foreman only).
  const access = useProjectAccessSettings(isManager ? projectId : undefined, isManager ? companyId : undefined, userId)
  const crew = access.rows.filter((r) => r.role === 'worker' || r.role === 'foreman')
  const onProject = crew.filter((r) => r.hasAccess)
  const known = crew.filter((r) => !r.hasAccess)

  const capabilities = capabilitiesFor(role)
  const [action, setAction] = useState<StageAction | null>(null)
  const [markStageId, setMarkStageId] = useState<string | null>(null)

  const status = project.status
  const stagesExist = stages.length > 0
  const day0 = !data.lastWorkerReportAt && !data.lastMarkAt && !data.hasStageHistory && photos.length === 0
  const freshInput = {
    status,
    lastWorkerReportAt: data.lastWorkerReportAt,
    lastMarkAt: data.lastMarkAt,
    lastMarkRole: data.lastMarkRole,
    peopleNames: onProject.map((p) => p.name),
    createdAt: project.created_at ?? null,
  }
  const fresh = freshnessView(freshInput, t, { gateOpen, fmt: formatDate })
  const lastAt = lastActivityAt(freshInput)
  const stale = (daysSince(lastAt) ?? 0) >= STALE_DAYS
  const hasPeople = onProject.length > 0
  const targetStage =
    stages.find((s) => s.id === data.lastChangedStageId && s.progressPercent < 100) ??
    stages.find((s) => s.progressPercent < 100) ??
    stages[0]

  // 03 §5.1: first matching row wins, exactly one main action. k15 rows are off in this build.
  function mainAction(): { main: MainAction; line?: string; secondary?: ReactNode } {
    const mark: MainAction = { kind: 'mark', label: t('overview.markStage') }
    if (status !== 'active' || !stagesExist || !isManager) return { main: { kind: 'none' } }
    if (day0) {
      if (gateOpen && isGc) return { main: { kind: 'link', label: t('overview.next.inviteOpen'), to: `/project/${projectId}/settings#invite` } }
      // worker links need no email gate: the owner can bring a worker in on day 0
      return {
        main: { kind: 'mark', label: t('overview.next.action') },
        line: isGc ? t('links.invite.hint') : undefined,
        secondary: isGc ? (
          <Link to={`/project/${projectId}/links`} className={buttonClass({ variant: 'secondary', block: true })}>{t('links.invite.action')}</Link>
        ) : undefined,
      }
    }
    if (stale && gateOpen && hasPeople) {
      if (isGc) return { main: { kind: 'link', label: t('overview.openPeople'), to: `/project/${projectId}/settings?focus=silent` } }
      // Foreman: the reproach line plus something to do (stage 5 critic «Март» MED 5).
      return { main: mark, line: t('overview.staleForeman', { names: onProject.map((p) => p.name).join(', ') }) }
    }
    if (stale && !gateOpen && isGc && known.length + onProject.length > 0) {
      return {
        main: mark,
        secondary: <Link to={`/project/${projectId}/settings`} className={buttonClass({ variant: 'secondary' })}>{t('people.all')}</Link>,
      }
    }
    if (data.lastWorkerReportAt && data.lastEntryBy && data.lastEntryBy !== userId) {
      // PhotoViewer is not built yet; the latest report is the newest photo on «Фото».
      return { main: { kind: 'link', label: t('overview.openLastReport'), to: `/project/${projectId}/photos` } }
    }
    return { main: mark }
  }

  const { main, line, secondary } = mainAction()
  const markStage = stages.find((s) => s.id === markStageId) ?? null

  function closeAction() {
    setAction(null)
  }
  function completeAction() {
    setAction(null)
    onChanged?.()
  }
  function onStageAction(stage: StageProgress, kind: StageActionKind) {
    if (kind === 'mark') setMarkStageId(stage.id)
    else setAction({ kind, stageId: stage.id, stageName: stage.name })
  }

  const overlays = (
    <>
        <Sheet
          open={markStage !== null}
          onClose={() => {
            setMarkStageId(null)
            onChanged?.()
          }}
          title={markStage ? stageLabel(markStage.name) : t('overview.markStage')}
        >
          {markStage ? (
            <StageProgressControl
              value={markStage.progressPercent}
              label={stageLabel(markStage.name)}
              onCommit={(percent) => updateStageProgress(markStage.id, percent, role)}
            />
          ) : null}
        </Sheet>

        <Modal
          open={action !== null}
          onClose={closeAction}
          label={
            action?.kind === 'photo'
              ? t('overview.addPhoto')
              : action?.kind === 'task'
                ? t('overview.createTask')
                : t('overview.reportIssue')
          }
        >
          {action?.kind === 'photo' ? (
            <PhotoUploadForm
              projectId={projectId}
              fixedStageId={action.stageId}
              heading={t('overview.photoHeading', { stage: stageLabel(action.stageName) })}
              onUploaded={completeAction}
              onCancel={closeAction}
            />
          ) : null}
          {action?.kind === 'task' ? (
            <TaskForm projectId={projectId} defaultStageId={action.stageId} onCreated={completeAction} onCancel={closeAction} />
          ) : null}
          {action?.kind === 'issue' ? (
            <IssueForm projectId={projectId} onCreated={completeAction} onCancel={closeAction} />
          ) : null}
        </Modal>
    </>
  )

  // Overview, variant B (reference: docs/design-inputs/overview-variant-b.png, 05-ui.md §7).
  const desktop = useMediaQuery(LG_QUERY)

  const stateCard = (
    <section className={desktop ? 'flex flex-col gap-3' : 'flex flex-col gap-3 rounded-card border border-line bg-surface p-4'}>
      <p className="m-0 text-figure font-medium"><MonoNums text={t('overview.readyPercent', { percent: overallPercent })} /></p>
      <ProgressBar value={overallPercent} thickness="thick" label={t('overview.readiness')} />
      {isManager ? (
        <FreshnessChip icon={fresh.icon} className="self-start">{fresh.label}</FreshnessChip>
      ) : lastAt ? (
        <p className="m-0 text-body">{t('overview.updatedAt', { date: formatDate(lastAt) })}</p>
      ) : null}
      {!stagesExist ? (
        <p className="m-0 text-field">{isGc ? t('stages.emptyOwner') : t('stages.emptyAsk')}</p>
      ) : status === 'paused' && !isManager ? (
        <p className="m-0 text-field">{t('overview.clientPaused')}</p>
      ) : day0 && !isManager ? (
        <p className="m-0 text-field">{t('overview.notStartedReadOnly')}</p>
      ) : null}
      {line ? <p className="m-0 text-body">{line}</p> : null}
      {main.kind === 'mark' ? (
        <Button block onClick={() => setMarkStageId(targetStage?.id ?? null)}>{main.label}</Button>
      ) : main.kind === 'link' ? (
        <Link to={main.to} data-main="" className={buttonClass({ variant: 'primary', block: true })}>{main.label}</Link>
      ) : null}
      {secondary}
    </section>
  )

  // Same colour as the stage's lines in the 3D model: on desktop the list beside the model is its legend.
  const partByStage = new Map(stagesToParts(stages.map((stage) => ({ key: stage.id, name: stage.name, percent: stage.progressPercent, sortOrder: stage.sortOrder }))).map((m) => [m.key, m.part]))
  const stageActions = (stage: StageProgress) =>
    status === 'active' && (capabilities.photo || capabilities.task || capabilities.issue) && isManager ? (
      <StageActionButtons stageName={stageLabel(stage.name)} capabilities={capabilities} onAction={(kind) => onStageAction(stage, kind)} />
    ) : undefined
  const stagesList = (
    <ul className="m-0 flex flex-col p-0">
      {stages.map((stage) =>
        desktop ? (
          // 40 px rows: name · % · «…» and a thin bar; dates and «Отметил …» live on the «Этапы» tab
          <StageRow
            key={stage.id}
            variant="dense"
            name={
              <span className="flex min-w-0 items-center gap-2">
                {/* stage colour on the model's own navy (3:1 checked there); the navy ring keeps it visible on the light theme */}
                <span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-full" style={{ background: stageColor(partByStage.get(stage.id) ?? 'other'), boxShadow: '0 0 0 3px var(--house-bg)' }} />
                {/* long single words («Sanitaartehnika») wrap instead of running under the percent */}
                <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{breakHint(stageLabel(stage.name))}</span>
              </span>
            }
            percent={stage.progressPercent}
            state={{
              label: stage.progressPercent >= 100 ? t('house.ready') : stage.progressPercent > 0 ? t('house.working') : t('house.notStarted'),
              title: stage.lastChangeAt ? formatDateTimeSmart(stage.lastChangeAt) : undefined,
              fullName: stageLabel(stage.name),
            }}
            onPress={isManager && status === 'active' ? () => setMarkStageId(stage.id) : undefined}
            actions={stageActions(stage)}
          />
        ) : (
          <StageRow
            key={stage.id}
            variant={isManager ? 'overview' : 'readonly'}
            name={stageLabel(stage.name)}
            percent={stage.progressPercent}
            onPress={isManager && status === 'active' ? () => setMarkStageId(stage.id) : undefined}
            meta={stage.lastChangeAt ? formatDateTimeSmart(stage.lastChangeAt) : undefined}
            actions={stageActions(stage)}
          >
            <MarkedChip stage={stage} />
          </StageRow>
        ),
      )}
    </ul>
  )
  const stagesBlock = stagesExist ? <Section title={t('overview.stages')}>{stagesList}</Section> : null

  // Desktop shows two items per card so the row fits the screen; the full lists are one link away.
  const take = desktop ? 2 : 3
  const feedBlock = isManager ? (
    <Section title={desktop && feed.length ? `${t('overview.feedTitle')} · ${feed.length}` : t('overview.feedTitle')} dense={desktop}>
      {feed.length === 0 ? (
        <p className="m-0 text-body">{t('overview.feedEmpty')}</p>
      ) : (
        <>
          <FeedList entries={desktop ? feed : feed.slice(0, take)} dense={desktop} />
          {!desktop && feed.length > take ? (
            <Disclosure label={t('overview.feedAll')}>
              <FeedList entries={feed.slice(take)} dense={desktop} />
            </Disclosure>
          ) : null}
        </>
      )}
    </Section>
  ) : null

  const knownBlock = isGc && known.length > 0 ? (
    <KnownPeople
      rows={known}
      take={take}
      dense={desktop}
      onAdd={async (row) => {
        await access.toggleAccess(row.userId, true)
      }}
      allTo={`/project/${projectId}/settings`}
    />
  ) : null

  const photosBlock = photos.length > 0 ? (
    <Section
      title={t('overview.recentPhotos')}
      more={<Link to={`/project/${projectId}/photos`} className={buttonClass({ variant: 'ghost' }, 'self-start px-1')}>{t('overview.allPhotos')}</Link>}
    >
      <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0 lg:grid-cols-6">
        {photos.slice(0, desktop ? 6 : 3).map((photo) => <PhotoTile key={photo.id} photo={photo} />)}
      </ul>
    </Section>
  ) : null

  const issuesBlock = (
    <Section
      // desktop cards scroll inside: the count says how much is there
      title={desktop && activeIssues.length ? `${t('overview.activeIssues')} · ${activeIssues.length}` : t('overview.activeIssues')}
      dense={desktop}
      more={
        activeIssues.length > take ? (
          <Link to={`/project/${projectId}/issues`} className={buttonClass({ variant: 'ghost' }, 'self-start px-1')}>{t('overview.allIssues')}</Link>
        ) : undefined
      }
    >
      {activeIssues.length === 0 ? (
        <p className="m-0 text-body">{t('overview.noActiveIssues')}</p>
      ) : desktop ? (
        <IssueJournal issues={activeIssues} />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {(desktop ? activeIssues : activeIssues.slice(0, take)).map((issue) => <IssueRow key={issue.id} issue={issue} dense={desktop} />)}
        </ul>
      )}
    </Section>
  )

  const houseStages = stages.map((stage) => ({
    key: stage.id,
    name: stage.name,
    percent: stage.progressPercent,
    sortOrder: stage.sortOrder,
  }))

  // Desktop (≥ 1024 px), fits 1366×768 and 1440×900 without scrolling (check-overflow «fit»):
  //   one band — panel 33 % (state + main action) │ 3D model (height tied to the window) │ stage list —
  //   then a row of three compact cards of different form: issue log 5 │ feed protocol 4 │ people 3; photos below the fold.
  //   Reading order = DOM order = Tab order. Columns 4/4/4 up to 1279 px, 4/5/3 from 1280 px.
  // Phone: panel, the model right under it (~300 px, flat placeholder until it nears the screen,
  //   then three.js loads), stages, issues, people, feed, photos.
  if (desktop) {
    return (
      <div className="flex flex-col gap-4">
        <section className="grid grid-cols-12 overflow-hidden rounded-card border border-line bg-surface">
          <div className="col-span-4 min-w-0 border-r border-line p-4">{stateCard}</div>
          <div className="col-span-4 min-w-0 p-3 xl:col-span-5">
            {stagesExist ? <HouseModelBlock stages={houseStages} compact /> : null}
          </div>
          <div className="col-span-4 flex min-w-0 flex-col gap-2 border-l border-line p-4 xl:col-span-3">
            {stagesExist ? (
              <>
                <h2 className="m-0 text-field font-medium text-fg">{t('overview.stages')}</h2>
                {stagesList}
              </>
            ) : null}
          </div>
        </section>
        {/* «Чертёж»: three different forms — issue log (5) │ feed protocol (4) │ people list (3) */}
        {/* the cards stay direct children of data-fit (check-overflow counts `> section`) */}
        <div data-fit="cards" className="grid grid-cols-12 items-start gap-4 [&>*]:min-w-0 [&>*:nth-child(1)]:col-span-5 [&>*:nth-child(2)]:col-span-4 [&>*:nth-child(3)]:col-span-3">
          {issuesBlock}
          {feedBlock ?? <div />}
          {knownBlock ?? <div />}
        </div>
        {photosBlock}
        {overlays}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      {stateCard}
      {stagesExist ? (
        <LazyMount placeholder={<HousePlaceholder />}>
          <HouseModelBlock stages={houseStages} compact />
        </LazyMount>
      ) : null}
      {stagesBlock}
      {issuesBlock}
      {knownBlock}
      {feedBlock}
      {photosBlock}
      {overlays}
    </div>
  )
}

/** Until K15 the only report status is who marked it (residual И4-М2): no «Принято / Ждёт проверки / Проверено». */
function MarkedChip({ stage }: { stage: StageProgress }) {
  const { t } = useTranslation()
  if (!stage.lastChangeAt) return null
  const key =
    stage.lastChangeRole === 'gc'
      ? 'status.markedByOwner'
      : stage.lastChangeRole === 'foreman'
        ? 'status.markedByForeman'
        : 'status.markedByCrew'
  return <FreshnessChip className="self-start">{t(key)}</FreshnessChip>
}

/** Protocol time: «14:32» today, «23.08 14:32» (EN «23 Aug 14:32») otherwise (mono column of the desktop feed). */
function protocolTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const now = new Date()
  const time = new Intl.DateTimeFormat(intlTag(), { hour: '2-digit', minute: '2-digit' }).format(d)
  const today = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
  return today ? time : `${formatDayMonth(d)} ${time}`
}

function FeedList({ entries, dense = false }: { entries: FeedEntry[]; dense?: boolean }) {
  const { t } = useTranslation()
  if (dense) {
    // desktop: a protocol — time in a mono column on the left, the event on the right
    return (
      <ol className="m-0 flex list-none flex-col p-0">
        {entries.map((e) => {
          const name = e.name ?? t('common.noName')
          const stage = stageLabel(e.stage)
          return (
            <li key={`${e.kind}-${e.id}`} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 border-b border-line py-1 last:border-b-0">
              <time dateTime={e.at} title={formatDateTimeSmart(e.at)} className="num pt-px text-body text-muted-strong lg:text-meta">{protocolTime(e.at)}</time>
              <span className="text-body [overflow-wrap:anywhere] lg:text-meta">
                {e.kind === 'report'
                  ? t('activity.report', { name, stage, from: e.from, to: e.to })
                  : t('activity.photo', { name, stage })}
              </span>
            </li>
          )
        })}
      </ol>
    )
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-4 p-0">
      {entries.map((e) => {
        const name = e.name ?? t('common.noName')
        const stage = stageLabel(e.stage)
        return (
          <li key={`${e.kind}-${e.id}`} className={dense ? 'flex flex-col gap-1 border-b border-line pb-3 last:border-b-0' : 'flex flex-col gap-2 border-b border-line pb-4 last:border-b-0'}>
            <span className="text-body [overflow-wrap:anywhere]">
              {e.kind === 'report'
                ? t('activity.report', { name, stage, from: e.from, to: e.to })
                : t('activity.photo', { name, stage })}
            </span>
            <span className="num-col text-body text-muted-strong lg:text-meta"><MonoNums text={formatDateTimeSmart(e.at)} /></span>
          </li>
        )
      })}
    </ul>
  )
}

function KnownPeople({ rows, onAdd, allTo, take = 3, dense = false }: { rows: AccessRow[]; onAdd: (row: AccessRow) => Promise<void>; allTo: string; take?: number; dense?: boolean }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  return (
    <Section
      title={dense ? `${t('known.title')} · ${rows.length}` : t('known.title')}
      dense={dense}
      // dense (narrow card): «Все люди» goes under the list so the title keeps one line
      more={dense ? undefined : <Link to={allTo} className={buttonClass({ variant: 'ghost' }, 'self-start px-1')}>{t('people.all')}</Link>}
    >
      {dense ? null : <p className="m-0 text-body">{t('known.hint')}</p>}
      <ul className={dense ? 'm-0 flex list-none flex-col gap-2 p-0' : 'm-0 flex list-none flex-col gap-3 p-0'}>
        {(dense ? rows : rows.slice(0, take)).map((row) => (
          <li key={row.userId} className={dense ? 'flex items-center justify-between gap-2' : 'flex flex-wrap items-center justify-between gap-3 rounded-control border border-line p-3'}>
            <span title={dense ? `${row.name} · ${t(`roles.${row.role}`)}` : undefined} className={dense ? 'min-w-0 text-body [overflow-wrap:anywhere]' : 'min-w-0 text-field [overflow-wrap:anywhere]'}>
              {row.name} · {t(`roles.${row.role}`)}
            </span>
            <Button
              variant="secondary"
              className={dense ? 'size-12 shrink-0 px-0 pointer-fine:size-10' : undefined}
              aria-label={dense ? `${t('known.add')}: ${row.name}` : undefined}
              title={dense ? t('known.add') : undefined}
              loading={busy === row.userId}
              onClick={async () => {
                setBusy(row.userId)
                setError(null)
                try {
                  await onAdd(row)
                  setMessage(t('known.added', { name: row.name }))
                } catch (err) {
                  setError(`${t('known.addFailed')} ${toErrorMessage(err)}`)
                } finally {
                  setBusy(null)
                }
              }}
            >
              {dense ? (busy === row.userId ? null : <PlusIcon size={20} />) : t('known.add')}
            </Button>
          </li>
        ))}
      </ul>
      {dense ? <Link to={allTo} className={buttonClass({ variant: 'ghost' }, 'self-start px-1')}>{t('people.all')}</Link> : null}
      <p aria-live="polite" className="m-0 text-body empty:hidden">{message}</p>
      <ErrorMessage message={error} />
    </Section>
  )
}

function PhotoTile({ photo }: { photo: OverviewPhoto }) {
  const { t } = useTranslation()
  return (
    <li>
      {photo.url ? (
        <img
          src={photo.url}
          alt={photo.caption ?? t('common.projectPhoto')}
          loading="lazy"
          className="aspect-square w-full rounded-control object-cover"
        />
      ) : (
        <div className="flex aspect-square w-full items-center justify-center rounded-control bg-surface p-2 text-center text-body">
          {t('common.noPreview')}
        </div>
      )}
    </li>
  )
}

/**
 * Desktop issue log: № · issue · due · urgency, 1 px rules, mono figures. Each title links to «Проблемы».
 * Below 1280 px the card is narrow: no urgency column, an urgent issue is marked in the № cell, so the
 * title (wrapped, never cut) keeps room.
 */
function IssueJournal({ issues }: { issues: ActiveIssue[] }) {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const th = 'border-b border-line-strong px-1.5 py-0.5 text-left text-body font-medium lg:text-meta text-muted-strong'
  const td = 'border-b border-line px-1.5 align-middle'
  return (
    <table className="w-full table-fixed border-collapse text-body lg:text-meta">
      <colgroup>
        <col className="w-8" />
        <col />
        <col className="w-[6.5rem]" />
        <col className="hidden w-[7.25rem] xl:table-column" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col" className={th}>{t('overview.issueCols.no')}</th>
          <th scope="col" className={th}>{t('overview.issueCols.title')}</th>
          <th scope="col" className={th}>{t('overview.issueCols.due')}</th>
          <th scope="col" className={`${th} hidden xl:table-cell`}>{t('overview.issueCols.urgency')}</th>
        </tr>
      </thead>
      <tbody>
        {issues.map((issue, i) => (
          <tr key={issue.id} className="hover:bg-surface-2">
            <td className={`${td} num text-muted-strong`}>
              {i + 1}
              {issue.priority === 'high' ? (
                <span className="xl:hidden">
                  <span aria-hidden="true" className="ml-1 inline-block size-2 shrink-0 bg-stale" />
                  <span className="sr-only">{t('issues.urgent')}</span>
                </span>
              ) : null}
            </td>
            <td className={td}>
              <Link
                to={`/project/${id}/issues`}
                title={issue.title}
                className="flex min-h-10 items-center text-fg no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <span className="py-1 [overflow-wrap:anywhere]">{issue.title}</span>
              </Link>
            </td>
            <td className={`${td} num`}>{issue.dueDate ? formatDate(issue.dueDate) : '—'}</td>
            <td className={`${td} hidden xl:table-cell`}>
              {issue.priority === 'high' ? (
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="inline-block size-2 shrink-0 bg-stale" />
                  {t('issues.urgent')}
                </span>
              ) : (
                <span className="text-muted-strong">—</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function IssueRow({ issue, dense = false }: { issue: ActiveIssue; dense?: boolean }) {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  return (
    <li>
      <Link
        to={`/project/${id}/issues`}
        className={`flex min-h-12 items-start justify-between gap-3 rounded-control border border-l-4 border-line bg-page ${dense ? 'px-3 py-2 pointer-fine:min-h-10' : 'p-3'} text-fg no-underline hover:bg-surface focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus ${issueBorder(issue.priority)}`}
      >
        <span className="flex min-w-0 flex-col gap-2">
          <span title={dense ? issue.title : undefined} className={dense ? 'text-body [overflow-wrap:anywhere]' : 'text-field [overflow-wrap:anywhere]'}>{issue.title}</span>
          {issue.dueDate ? <span className="num-col text-body text-muted-strong lg:text-meta"><MonoNums text={t('common.due', { date: formatDate(issue.dueDate) })} /></span> : null}
        </span>
        <UrgentBadge priority={issue.priority} />
      </Link>
    </li>
  )
}

/** Flat stand-in for the 3D model on a phone (300 px, model navy) until the model is near the screen. */
function HousePlaceholder() {
  const { t } = useTranslation()
  return (
    <div className="flex h-[300px] items-end rounded-card border border-inverse-line p-4 text-body text-on-inverse" style={{ background: 'var(--house-bg)' }}>
      {t('house.title')}
    </div>
  )
}

/** Mounts `children` only when the placeholder comes within 200 px of the viewport (lazy three.js on phones). */
function LazyMount({ placeholder, children }: { placeholder: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // no IntersectionObserver (very old browser): just show the model
  const [shown, setShown] = useState(() => typeof IntersectionObserver !== 'function')
  useEffect(() => {
    const el = ref.current
    if (!el || shown) return
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setShown(true); io.disconnect() }
    }, { rootMargin: '200px' })
    io.observe(el)
    return () => io.disconnect()
  }, [shown])
  return <div ref={ref}>{shown ? children : placeholder}</div>
}
