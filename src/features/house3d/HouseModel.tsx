import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type Dispatch } from 'react'
import { PlayIcon } from '../../components/icons'
import { createHouseScene, type HouseScene } from './houseScene'
import { SelectedReport } from './SelectedReport'
import { initialSelection, selectionReducer, type SelectionAction, type SelectionState } from './selection'
import { HOUSE_BG, STAGE_COLORS } from './palette'
import { StageRows } from './StageRows'
import { StageCard } from './StageCard'
import { useHouseStrings } from './strings'
import { StageChipStrip } from './StageChips'
import type { Callout } from './houseAnnotations'
import './house3d.css'
import { STAGE_PARTS, isStagePart, type HouseRendererSnapshot, type MappedStage, type StagePart } from './types'
import { stageLabel } from '../../i18n/stageLabel'
import { useTranslation } from 'react-i18next'


const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'
const subscribeReduced = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
const usePrefersReducedMotion = () => useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED_QUERY).matches)

export interface HouseModelProps {
  reports?: boolean
  stages: MappedStage[]
  height?: number
  /** Drag to rotate and auto-rotation. Picking works either way. */
  interactive?: boolean
  initialAngle?: number
  /** Overrides the system prefers-reduced-motion setting (dev page). */
  reducedMotion?: boolean
  /** Lifted selection state, for callers that drive the selection themselves. */
  selection?: [SelectionState, Dispatch<SelectionAction>]
  onRendererDispose?: (snapshot: HouseRendererSnapshot) => void
  /** Overview variant B: the model sits in a ~460 px middle column next to the stage list,
      so the stage card goes under the canvas and the own stage list is left out (the column
      beside is the list); the stage chips stay: colour legend and keyboard selection. */
  compact?: boolean
}

export function HouseModel({ reports, stages, height, interactive = true, initialAngle = 35, reducedMotion, selection, onRendererDispose, compact = false }: HouseModelProps) {
  const t = useHouseStrings()
  const host = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HouseScene | null>(null)
  const ownSelection = useReducer(selectionReducer, initialSelection)
  const [{ selected }, dispatch] = selection ?? ownSelection
  const systemReduced = usePrefersReducedMotion()
  const reduced = reducedMotion ?? systemReduced
  const [failed, setFailed] = useState(false)
  const [playingPart, setPlayingPart] = useState<StagePart | null>(null)

  // One stage per model part (first wins), in catalogue order.
  const modelStages = useMemo(() => {
    const seen = new Set<StagePart>()
    return stages.filter(stage => isStagePart(stage.part) && !seen.has(stage.part) && seen.add(stage.part))
      .sort((a, b) => (a.sortOrder ?? STAGE_PARTS.indexOf(a.part as StagePart) + 1) - (b.sortOrder ?? STAGE_PARTS.indexOf(b.part as StagePart) + 1))
  }, [stages])
  const percents = useMemo(() => Object.fromEntries(modelStages.map(stage => [stage.part, stage.percent])) as Partial<Record<StagePart, number>>, [modelStages])

  const live = useRef({ dispatch, onRendererDispose, reduced, percents, selected, callouts: [] as Callout[] })
  useEffect(() => { live.current = { ...live.current, dispatch, onRendererDispose, reduced, percents, selected } })

  useEffect(() => {
    const root = host.current
    if (!root) return
    let scene: HouseScene
    try {
      scene = createHouseScene(root, {
        interactive, initialAngle, reducedMotion: live.current.reduced,
        onPick: part => live.current.dispatch(part ? { type: 'toggle', part } : { type: 'clear' }),
        onPlaybackStage: setPlayingPart,
        onContextLost: () => setFailed(true),
      })
    } catch {
      queueMicrotask(() => setFailed(true))
      return
    }
    scene.setProgress(live.current.percents); scene.select(live.current.selected); scene.setCallouts(live.current.callouts)
    sceneRef.current = scene
    return () => {
      sceneRef.current = null
      const snapshot = scene.dispose()
      setPlayingPart(null)
      live.current.onRendererDispose?.(snapshot)
    }
  }, [interactive, initialAngle])

  useEffect(() => { sceneRef.current?.setProgress(percents) }, [percents])
  useEffect(() => { sceneRef.current?.select(selected) }, [selected])
  useEffect(() => { sceneRef.current?.setReducedMotion(reduced) }, [reduced])

  // Callouts on the model: the stage being played or selected; otherwise the finished stages,
  // the latest few only (2 on the compact model, 4 on the full one), so the model stays readable.
  const { t: translate, i18n: { language: lang } } = useTranslation()
  const callouts = useMemo<Callout[]>(() => {
    // template stage names are stored in Russian: shown in the page language (stageLabel)
    const toCallout = (stage: MappedStage): Callout => ({ part: stage.part as StagePart, name: stageLabel(stage.name, lang), percent: stage.percent })
    const focus = playingPart ?? selected
    if (focus) return modelStages.filter(stage => stage.part === focus).map(toCallout)
    return modelStages.filter(stage => stage.percent >= 100).slice(-(compact ? 2 : 4)).map(toCallout)
  }, [modelStages, playingPart, selected, compact, lang])
  useEffect(() => { live.current.callouts = callouts; sceneRef.current?.setCallouts(callouts) }, [callouts])

  // Esc clears the selection and stops playback.
  useEffect(() => {
    if (!selected && !playingPart) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      dispatch({ type: 'clear' }); sceneRef.current?.stopPlayback()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [selected, playingPart, dispatch])

  // While playback runs, the first click anywhere only stops it.
  useEffect(() => {
    if (!playingPart) return
    const stop = (event: MouseEvent) => { event.stopPropagation(); event.preventDefault(); sceneRef.current?.stopPlayback() }
    document.addEventListener('click', stop, true)
    return () => document.removeEventListener('click', stop, true)
  }, [playingPart])

  const toggle = (part: StagePart) => dispatch({ type: 'toggle', part })
  const play = () => { dispatch({ type: 'clear' }); sceneRef.current?.play(modelStages.map(stage => stage.part as StagePart)) }

  const selectedStage = selected ? modelStages.find(stage => stage.part === selected) ?? null : null
  const playingStage = playingPart ? modelStages.find(stage => stage.part === playingPart) : null
  const rows = stages.map(stage => `${stageLabel(stage.name)}: ${Math.round(stage.percent)}%`).join(', ')

  const playButton = !failed && modelStages.length ? <button type="button" data-house-play="" onClick={play} disabled={!!playingPart}
          className="inline-flex min-h-12 cursor-pointer items-center gap-1.5 rounded-control bg-inverse-line px-3 text-body pointer-fine:min-h-9 text-on-inverse hover:bg-inverse focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-inverse disabled:cursor-default disabled:opacity-60">
          <PlayIcon size={16} aria-hidden />{t.play}
        </button> : null

  const chips = modelStages.map(stage => <button key={stage.key} type="button" data-house-chip="" aria-pressed={selected === stage.part} onClick={() => toggle(stage.part as StagePart)}
          className="inline-flex min-h-12 shrink-0 cursor-pointer items-center gap-1.5 rounded-chip border border-inverse-line px-2.5 text-body text-on-inverse pointer-fine:min-h-9 lg:text-meta transition-colors hover:border-on-inverse focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-inverse aria-pressed:border-on-inverse aria-pressed:bg-inverse-line">
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: STAGE_COLORS[stage.part as StagePart] }} aria-hidden />{stageLabel(stage.name)}
        </button>)

  return <section aria-label={t.title} className="overflow-hidden rounded-card border border-inverse-line text-on-inverse" style={{ background: HOUSE_BG }}>
    {compact && <h2 className="px-4 pt-3 text-body font-medium">{translate('house.diagram')}</h2>}
    <div className={compact ? undefined : "lg:grid lg:grid-cols-[minmax(0,1fr)_17rem]"}>
      {!failed
        ? <div ref={host} className={compact ? "house3d-canvas house3d-canvas--fit w-full" : "house3d-canvas w-full"} style={height ? { height } : undefined} role="img" aria-label={t.modelLabel(rows)} />
        : <p className="p-4 text-body text-on-inverse">{t.fallback}</p>}
      <aside aria-live="polite" className={compact ? "border-t border-inverse-line px-3 py-2" : "min-h-24 border-t border-inverse-line p-4 lg:border-l lg:border-t-0"}>
        {playingStage
          ? <div className="space-y-1">
              <p className="text-body text-on-inverse">{t.playing}</p>
              <p className="text-h3 font-medium" style={{ color: STAGE_COLORS[playingStage.part as StagePart] }}>{stageLabel(playingStage.name)}</p>
              <p className="text-body text-on-inverse">{t.playInterrupt}</p>
            </div>
          : <div className={compact ? "flex flex-wrap items-center justify-between gap-2" : undefined}>
              <StageCard stage={selectedStage} part={selected} counts={null}
                doneStages={modelStages.filter(stage => stage.percent >= 100).length} totalStages={modelStages.length}
                onClose={() => dispatch({ type: 'clear' })} hideHint={compact} />
              {reports && selectedStage && <SelectedReport key={selectedStage.key} stageId={selectedStage.key} />}
              {compact ? playButton : null}
            </div>}
      </aside>
    </div>
    <div className={compact ? "space-y-2 border-t border-inverse-line p-3" : "space-y-4 border-t border-inverse-line p-4"}>
      {compact
        ? <StageChipStrip label={t.stageLegend}>{chips}</StageChipStrip>
        : <div role="group" aria-label={t.stageLegend} className="flex flex-wrap gap-1.5">{chips}</div>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {compact ? null : <ul aria-label={t.stateLegend} className="flex flex-wrap gap-x-4 gap-y-1 text-body text-on-inverse lg:text-meta">
          <li className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-on-inverse" aria-hidden />{t.ready} {compact ? null : <span className="text-on-inverse">({t.readyHint})</span>}</li>
          <li className="flex items-center gap-1.5"><span className="flex h-0.5 w-5 overflow-hidden" aria-hidden><span className="w-1/2 bg-on-inverse" /><span className="w-1/2 bg-inverse-line" /></span>{t.working} {compact ? null : <span className="text-on-inverse">({t.workingHint})</span>}</li>
          <li className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-inverse-line" aria-hidden />{t.notStarted} {compact ? null : <span className="text-on-inverse">({t.notStartedHint})</span>}</li>
        </ul>}
        {compact ? null : playButton}
      </div>
      {compact ? null : <StageRows stages={stages} selected={selected} onSelect={toggle} />}
    </div>
  </section>
}
