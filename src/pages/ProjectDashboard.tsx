import { LateNotice } from '../components/LateNotice'
import { useReducer, useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { stageLabel } from '../i18n/stageLabel'
import { intlTag } from '../i18n'
import { useAuth } from '../hooks/useAuth'
import { useProjectOverview } from '../hooks/useProjectOverview'
import type { ActiveIssue, FeedEntry, OverviewPhoto, ProjectOverview, StageProgress } from '../hooks/useProjectOverview'
import { useProjectAccessSettings } from '../hooks/useProjectAccessSettings'
import { usePendingReviewCount } from '../hooks/usePendingReviewCount'
import { isReportReviewOn } from '../lib/reportReview'
import { writeLockKey } from '../lib/writeLock'
import { useProjectWriteLock } from '../hooks/useWriteLock'
import { WriteLockNote } from '../components/AccountBanners'
import type { WriteLock } from '../lib/writeLock'
import type { AccessRow } from '../hooks/useProjectAccessSettings'
import type { UserRole } from '../types'
import { formatDate, formatDateTimeSmart, formatDayMonth, toErrorMessage } from '../lib/format'
import { daysSince, freshnessView, isGateOpen, lastActivityAt, STALE_DAYS } from '../lib/freshness'
import { updateStageProgress } from '../lib/stages'
import { issueBorder } from '../lib/issues'
import { Button, Disclosure, FreshnessChip, LG_QUERY, MonoNums, NetBar, ProgressBar, Sheet, Skeleton, StageRow, buttonClass, useMediaQuery } from '../components/ui'
import { ErrorMessage } from '../components/ErrorMessage'
import { Modal } from '../components/Modal'
import { PhotoUploadForm } from '../components/PhotoUploadForm'
import { TaskForm } from '../components/TaskForm'
import { IssueForm } from '../components/IssueForm'
import { StageActionButtons } from '../components/StageActionButtons'
import type { StageActionCapabilities, StageActionKind } from '../components/StageActionButtons'
import { StageProgressControl } from '../components/StageProgressControl'
import { HouseModelBlock } from '../features/house3d/HouseModelBlock'
import { initialSelection, selectionReducer } from '../features/house3d/selection'
import { isStagePart } from '../features/house3d/types'
import { stagesToParts } from '../features/house3d/stagesToParts'
import { cx } from '../components/ui/cx'
import { OverviewDecisions } from '../components/OverviewDecisions'
import { decisionsFor } from '../lib/decisions'
import { isoDay } from '../lib/attention'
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
    return (
      <div className="flex flex-col gap-4">
        <NetBar />
        <ErrorMessage message={error ?? t('overview.loadFailed')} onRetry={reload} />
      </div>
    )
  }

  // «no network» strip on the overview too, like every other tab (R1-39, QA-05-8)
  return (
    <>
      <NetBar />
      <ProjectDashboardView
        data={data}
        projectId={id ?? ''}
        role={profile?.role}
        userId={user?.id}
        companyId={profile?.company_id ?? undefined}
        onChanged={reload}
      />
    </>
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

/** Overview block. `card` (desktop): a bordered card, 24–28 px inside, title with its count; nothing scrolls inside. */
function Section({ title, children, more, card = false, block }: { title: string; children: ReactNode; more?: ReactNode; card?: boolean; block?: string }) {
  if (card) {
    return (
      <section data-block={block} className="flex min-w-0 flex-col gap-4 rounded-card border border-line bg-surface p-6 xl:p-7">
        <h2 className="m-0 text-h3 font-medium text-fg">{title}</h2>
        {children}
        {more}
      </section>
    )
  }
  return (
    <section data-block={block} className="flex flex-col gap-3">
      <h2 className="m-0 text-h2 font-medium text-fg">{title}</h2>
      {children}
      {more}
    </section>
  )
}

/** «Näita kõiki (N)» under a desktop list of the first {@link DESKTOP_ROWS} rows: opens the rest in place. */
function ShowAll({ count, open, onToggle, controls }: { count: number; open: boolean; onToggle: () => void; controls: string }) {
  const { t } = useTranslation()
  return (
    <button type="button" aria-expanded={open} aria-controls={controls} onClick={onToggle} className={buttonClass({ variant: 'ghost' }, 'self-start px-1')}>
      {open ? t('overview.showLess') : t('overview.showAll', { count })}
    </button>
  )
}

/** Desktop lists (issues, feed, people) show this many rows; the rest is one click away, never a scroll box. */
const DESKTOP_ROWS = 5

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
  const pendingReviews = usePendingReviewCount(isManager && isReportReviewOn() ? projectId : null)
  // trial over: marks and stage actions are off before a tap, the reason stands in the main slot (R1-9)
  const lock = useProjectWriteLock()
  // what waits for this person comes before everything else; paused, completed and read-only objects take no action
  const canDecide = isManager && project.status === 'active' && !lock
  const decisions = canDecide ? decisionsFor({ issues: activeIssues, pendingReviews, deadline: project.deadline, overallPercent }, isoDay(new Date())) : []
  const [action, setAction] = useState<StageAction | null>(null)
  const selection = useReducer(selectionReducer, initialSelection)
  const model = useRef<HTMLDivElement>(null)
  const [markStageId, setMarkStageId] = useState<string | null>(null)
  // Overview, two columns from 1024 px (owner 2026-12-03, variant E; reference 05-ui.md §7)
  const desktop = useMediaQuery(LG_QUERY)
  const [issuesOpen, setIssuesOpen] = useState(false)
  const [feedOpen, setFeedOpen] = useState(false)
  const issuesId = useId()
  const feedId = useId()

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

  // 03 §5.1: first matching row wins, exactly one main action. The state of the object decides it
  // (review 2026-12): decisions first (urgent issue, reports to review, overdue), then the rows below.
  function mainAction(): { main: MainAction; line?: string; secondary?: ReactNode } {
    const mark: MainAction = { kind: 'mark', label: t('overview.markStage') }
    if (status !== 'active' || !stagesExist || !isManager) return { main: { kind: 'none' } }
    if (lock) return { main: { kind: 'none' }, line: t(writeLockKey(lock)) }
    // the first decision carries the page's one main button (OverviewDecisions)
    if (decisions.length) return { main: { kind: 'none' } }
    if (day0) {
      if (gateOpen && isGc) return { main: { kind: 'link', label: t('overview.next.inviteOpen'), to: `/project/${projectId}/settings#invite` } }
      // worker links need no email gate: the owner can bring a worker in on day 0
      return {
        main: { kind: 'mark', label: t('overview.next.action') },
        line: isGc ? t('links.invite.hint') : undefined,
        secondary: isGc ? (
          <Link to={`/project/${projectId}/links`} className={buttonClass({ variant: 'secondary', block: !desktop })}>{t('links.invite.action')}</Link>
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

  // State card: the figure, its bar, freshness and the one main action. On a desktop the buttons
  // keep their own width in a row (a 600 px yellow bar would shout); on a phone they fill the card.
  const stateCard = (
    <section data-block="state" className={desktop ? 'flex min-w-0 flex-col gap-5 rounded-card border border-line bg-surface p-6 xl:p-7' : 'flex flex-col gap-3 rounded-card border border-line bg-surface p-4'}>
      {/* «44 % valmis»: the figure at figure size, the word one step down (hierarchy by size, not weight) */}
      <p className="m-0 text-h2 font-medium [&_.num]:text-figure"><MonoNums text={t('overview.readyPercent', { percent: overallPercent })} /></p>
      <ProgressBar value={overallPercent} label={t('overview.readiness')} />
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
      {main.kind !== 'none' || secondary ? (
        <div className={desktop ? 'flex flex-wrap gap-3' : 'flex flex-col gap-3'}>
          {main.kind === 'mark' ? (
            <Button block={!desktop} onClick={() => setMarkStageId(targetStage?.id ?? null)}>{main.label}</Button>
          ) : main.kind === 'link' ? (
            <Link to={main.to} data-main="" className={buttonClass({ variant: 'primary', block: !desktop })}>{main.label}</Link>
          ) : null}
          {secondary}
        </div>
      ) : null}
    </section>
  )

  // The row keeps its mark action. The adjacent model button only changes the selection.
  const partByStage = new Map(stagesToParts(stages.map((stage) => ({ key: stage.id, name: stage.name, percent: stage.progressPercent, sortOrder: stage.sortOrder }))).map((m) => [m.key, m.part]))
  function locate(stage: StageProgress) {
    const part = partByStage.get(stage.id)
    if (!part || !isStagePart(part)) return null
    const active = selection[0].selected === part
    return <button type="button" className="bp-locate" aria-pressed={active}
      aria-label={t('house.locate') + ' · ' + stageLabel(stage.name)}
      title={t('house.locate')} onClick={() => {
        selection[1]({ type: 'toggle', part })
        if (!active && !desktop) model.current?.scrollIntoView({ block: 'center' })
      }}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
        <path d="M12 2 2 7v10l10 5 10-5V7L12 2Zm0 10L2 7m10 5 10-5m-10 5v10" />
      </svg>
    </button>
  }
  const stageActions = (stage: StageProgress) =>
    status === 'active' && !lock && (capabilities.photo || capabilities.task || capabilities.issue) && isManager ? (
      <StageActionButtons stageName={stageLabel(stage.name)} capabilities={capabilities} onAction={(kind) => onStageAction(stage, kind)} />
    ) : undefined
  const stagesList = (
    <ul className="m-0 flex flex-col p-0">
      {stages.map((stage) => (
          // one line at every width: name · % · «…» and a thin bar; dates and «Отметил …» live on the «Этапы» tab
          <StageRow
            key={stage.id}
            variant="dense"
            leading={locate(stage)}
            className="bp-stage-line"
            name={
              <span className="flex min-w-0 items-center gap-2">
                {/* whole words, no syllable breaks: the side column leaves «Sanitaartehnika» room on one line */}
                <span className="min-w-0 [overflow-wrap:break-word]">{stageLabel(stage.name)}</span>
              </span>
            }
            percent={stage.progressPercent}
            state={{
              label: stage.progressPercent >= 100 ? t('house.ready') : stage.progressPercent > 0 ? t('house.working') : t('house.notStarted'),
              title: stage.lastChangeAt ? formatDateTimeSmart(stage.lastChangeAt) : undefined,
              fullName: stageLabel(stage.name),
            }}
            onPress={isManager && status === 'active' && !lock ? () => setMarkStageId(stage.id) : undefined}
            actions={stageActions(stage)}
          />
      ))}
    </ul>
  )
  const stagesBlock = stagesExist ? <Section title={t('overview.stages')} card={desktop} block="stages">{stagesList}</Section> : null

  // Phone: three items and a «Все …» disclosure or link. Desktop: the first five rows and «Näita kõiki (N)».
  const take = desktop ? DESKTOP_ROWS : 3
  const feedShown = desktop && feedOpen ? feed : feed.slice(0, take)
  const feedBlock = isManager ? (
    <Section
      title={desktop && feed.length ? `${t('overview.feedTitle')} · ${feed.length}` : t('overview.feedTitle')}
      card={desktop}
      block="feed"
      more={desktop && feed.length > take ? <ShowAll count={feed.length} open={feedOpen} onToggle={() => setFeedOpen(!feedOpen)} controls={feedId} /> : undefined}
    >
      {feed.length === 0 ? (
        <p className="m-0 text-body">{t('overview.feedEmpty')}</p>
      ) : (
        <>
          <FeedList id={feedId} entries={feedShown} dense={desktop} />
          {!desktop && feed.length > take ? (
            <Disclosure label={t('overview.feedAll')}>
              <FeedList entries={feed.slice(take)} />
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
      lock={lock}
      onAdd={async (row) => {
        await access.toggleAccess(row.userId, true)
      }}
      allTo={`/project/${projectId}/settings`}
    />
  ) : null

  const photosBlock = photos.length > 0 ? (
    <Section
      title={t('overview.recentPhotos')}
      block="photos"
      more={<Link to={`/project/${projectId}/photos`} className={buttonClass({ variant: 'ghost' }, 'self-start px-1')}>{t('overview.allPhotos')}</Link>}
    >
      <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0 lg:grid-cols-6">
        {photos.slice(0, desktop ? 6 : 3).map((photo) => <PhotoTile key={photo.id} photo={photo} />)}
      </ul>
    </Section>
  ) : null

  // phone: urgent issues already stand in the decisions, so only the others are listed; none left → no block
  const issuesHere = desktop || !decisions.length ? activeIssues : activeIssues.filter((i) => i.priority !== 'high')
  const issuesBlock = !desktop && issuesHere.length === 0 ? null : (
    <Section
      title={desktop && activeIssues.length ? `${t('overview.activeIssues')} · ${activeIssues.length}` : t('overview.activeIssues')}
      card={desktop}
      block="issues"
      more={
        desktop ? (
          activeIssues.length > take ? <ShowAll count={activeIssues.length} open={issuesOpen} onToggle={() => setIssuesOpen(!issuesOpen)} controls={issuesId} /> : undefined
        ) : issuesHere.length > take ? (
          <Link to={`/project/${projectId}/issues`} className={buttonClass({ variant: 'ghost' }, 'self-start px-1')}>{t('overview.allIssues')}</Link>
        ) : undefined
      }
    >
      {activeIssues.length === 0 ? (
        <p className="m-0 text-body">{t('overview.noActiveIssues')}</p>
      ) : desktop ? (
        <IssueJournal id={issuesId} issues={issuesOpen ? activeIssues : activeIssues.slice(0, take)} />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {issuesHere.slice(0, take).map((issue) => <IssueRow key={issue.id} issue={issue} />)}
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

  // Desktop (≥ 1024 px; the page is at most 1120 px wide, so this holds past 1500 px too):
  //   two columns, 3 : 2 — left: state card, 3D model, issue log, feed; right: stages, people;
  //   photos under both. 32 px between blocks, 24–28 px inside the cards, nothing scrolls inside
  //   (lists show five rows and «Näita kõiki (N)»). Reading order = DOM order = Tab order.
  //   check-overflow «overview-layout» checks all of it at 1024–1600 px.
  // Both start with the decisions, full width. Phone: panel, stages, photos, issues, feed, then the model (secondary since review 2026-12: ~300 px, flat
  //   placeholder until it nears the screen, then three.js loads), people.
  if (desktop) {
    // a new object (no stages) and no people to add: nothing for the right column, the left one takes the row
    const side = stagesBlock || knownBlock
    return (
      <div className="flex flex-col gap-8">
        {canDecide && stagesExist ? <OverviewDecisions items={decisions} projectId={projectId} /> : null}
        <div className={side ? 'grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start gap-8' : 'flex flex-col'}>
          <div data-overview-col="main" className="flex min-w-0 flex-col gap-8">
            {stateCard}
            {stagesExist ? (
              <div data-block="model" className="bp-building">
                {/* the state card and the stages first; three.js (≈110 KB br) when the browser is idle (QA R1-37) */}
                <LazyMount placeholder={<HousePlaceholder fit />}><HouseModelBlock stages={houseStages} selection={selection} reports={isManager && isReportReviewOn()} compact /></LazyMount>
              </div>
            ) : null}
            {issuesBlock}
            {feedBlock}
          </div>
          {side ? (
            <div data-overview-col="side" className="flex min-w-0 flex-col gap-8">
              {stagesBlock}
              {knownBlock}
            </div>
          ) : null}
        </div>
        {photosBlock}
        {overlays}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      {canDecide && stagesExist ? <OverviewDecisions items={decisions} projectId={projectId} /> : null}
      {stateCard}
      {stagesBlock}
      {photosBlock}
      {issuesBlock}
      {feedBlock}
      {stagesExist ? (
        <div ref={model} className="bp-building"><LazyMount placeholder={<HousePlaceholder />}>
          <HouseModelBlock stages={houseStages} selection={selection} reports={isManager && isReportReviewOn()} compact />
        </LazyMount></div>
      ) : null}
      {knownBlock}
      {overlays}
    </div>
  )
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

function FeedList({ id, entries, dense = false }: { id?: string; entries: FeedEntry[]; dense?: boolean }) {
  const { t } = useTranslation()
  if (dense) {
    // desktop: a protocol — time in a mono column on the left, the event on the right, 1 px rules between
    return (
      <ol id={id} className="m-0 flex list-none flex-col p-0">
        {entries.map((e) => {
          const name = e.name ?? t('common.noName')
          const stage = stageLabel(e.stage)
          return (
            <li key={`${e.kind}-${e.id}`} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 border-t border-line py-3">
              <time dateTime={e.at} title={formatDateTimeSmart(e.at)} className="num text-body text-muted-strong">{protocolTime(e.at)}</time>
              <span className="text-body [overflow-wrap:break-word]">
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
    <ul id={id} className="m-0 flex list-none flex-col gap-4 p-0">
      {entries.map((e) => {
        const name = e.name ?? t('common.noName')
        const stage = stageLabel(e.stage)
        return (
          <li key={`${e.kind}-${e.id}`} className="flex flex-col gap-2 border-b border-line pb-4 last:border-b-0">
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

/** «Add to site» on the overview. In read-only / paused / completed the server refuses project_access: no button, the reason instead (QA 2027-01 R3-9). */
function KnownPeople({ rows, onAdd, allTo, take = 3, dense = false, lock = null }: { rows: AccessRow[]; onAdd: (row: AccessRow) => Promise<void>; allTo: string; take?: number; dense?: boolean; lock?: WriteLock | null }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  return (
    <Section
      title={dense ? `${t('known.title')} · ${rows.length}` : t('known.title')}
      card={dense}
      block="people"
      // desktop card: «Все люди» goes under the list (the people page lists everyone, so no «Näita kõiki» here)
      more={dense ? undefined : <Link to={allTo} className={buttonClass({ variant: 'ghost' }, 'self-start px-1')}>{t('people.all')}</Link>}
    >
      {dense ? null : <p className="m-0 text-body">{t('known.hint')}</p>}
      <WriteLockNote lock={lock} />
      <ul className={dense ? 'm-0 flex list-none flex-col p-0' : 'm-0 flex list-none flex-col gap-3 p-0'}>
        {rows.slice(0, take).map((row) => (
          <li key={row.userId} className={dense ? 'flex items-center justify-between gap-3 border-t border-line py-3' : 'flex flex-wrap items-center justify-between gap-3 rounded-control border border-line p-3'}>
            <span className={dense ? 'min-w-0 text-body [overflow-wrap:anywhere]' : 'min-w-0 text-field [overflow-wrap:anywhere]'}>
              {row.name} · {t(`roles.${row.role}`)}
            </span>
            {lock ? null : <Button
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
            </Button>}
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

/** Desktop issue log: № · issue · due · urgency, 1 px rules, mono figures. Each title links to «Проблемы»; titles wrap, never cut. */
function IssueJournal({ id, issues }: { id?: string; issues: ActiveIssue[] }) {
  const { t } = useTranslation()
  const { id: projectId } = useParams<{ id: string }>()
  const th = 'border-b border-line-strong px-2 pb-2 text-left text-body font-medium lg:text-meta text-muted-strong'
  const td = 'border-b border-line px-2 py-1 align-middle'
  return (
    <table id={id} className="w-full table-fixed border-collapse text-body">
      <colgroup>
        <col className="w-10" />
        <col />
        <col className="w-[7.5rem]" />
        <col className="w-[7.5rem]" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col" className={th}>{t('overview.issueCols.no')}</th>
          <th scope="col" className={th}>{t('overview.issueCols.title')}</th>
          <th scope="col" className={th}>{t('overview.issueCols.due')}</th>
          <th scope="col" className={th}>{t('overview.issueCols.urgency')}</th>
        </tr>
      </thead>
      <tbody>
        {issues.map((issue, i) => (
          <tr key={issue.id} className="hover:bg-surface-2">
            <td className={`${td} num text-muted-strong`}>{i + 1}</td>
            <td className={td}>
              <Link
                to={`/project/${projectId}/issues`}
                className="flex min-h-10 items-center text-fg no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <span className="py-1 [overflow-wrap:break-word]">{issue.title}</span>
              </Link>
            </td>
            <td className={`${td} num text-muted-strong`}>{issue.dueDate ? formatDate(issue.dueDate) : '—'} <LateNotice due={issue.dueDate} /></td>
            <td className={td}>
              {issue.priority === 'high' ? (
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="inline-block size-2.5 shrink-0 bg-stale" />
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

function IssueRow({ issue }: { issue: ActiveIssue }) {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  return (
    <li>
      <Link
        to={`/project/${id}/issues`}
        className={`flex min-h-12 items-start justify-between gap-3 rounded-control border border-l-4 border-line bg-page p-3 text-fg no-underline hover:bg-surface focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus ${issueBorder(issue.priority)}`}
      >
        <span className="flex min-w-0 flex-col gap-2">
          <span className="text-field [overflow-wrap:anywhere]">{issue.title}</span>
          {issue.dueDate ? <span className="num-col text-body text-muted-strong lg:text-meta"><MonoNums text={t('common.due', { date: formatDate(issue.dueDate) })} /></span> : null}
          <LateNotice due={issue.dueDate} />
        </span>
        <UrgentBadge priority={issue.priority} />
      </Link>
    </li>
  )
}

/**
 * Flat stand-in for the 3D model (model navy) until it loads. Phone: 300 px. `fit`: the desktop
 * column, the same height as the compact model (house3d-canvas--fit), so nothing moves when it comes.
 */
function HousePlaceholder({ fit = false }: { fit?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className={cx('flex items-end rounded-card border border-inverse-line p-4 text-body text-on-inverse', fit ? 'house3d-canvas--fit' : 'h-[300px]')} style={{ background: 'var(--house-bg)' }}>
      {t('house.title')}
    </div>
  )
}

/**
 * Mounts `children` only when the placeholder comes within 200 px of the viewport (lazy three.js on
 * phones), and then at the browser's next idle moment (at most 2 s later), so on a desktop, where the
 * model is on the first screen, the page's own content renders and settles first.
 */
function LazyMount({ placeholder, children }: { placeholder: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // no IntersectionObserver (very old browser): just show the model
  const [shown, setShown] = useState(() => typeof IntersectionObserver !== 'function')
  useEffect(() => {
    const el = ref.current
    if (!el || shown) return
    let idle = 0
    let timer = 0
    const show = () => {
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(() => setShown(true), { timeout: 2000 })
      else timer = window.setTimeout(() => setShown(true), 300)
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); show() }
    }, { rootMargin: '200px' })
    io.observe(el)
    return () => {
      io.disconnect()
      if (idle) window.cancelIdleCallback(idle)
      if (timer) window.clearTimeout(timer)
    }
  }, [shown])
  return <div ref={ref}>{shown ? children : placeholder}</div>
}
