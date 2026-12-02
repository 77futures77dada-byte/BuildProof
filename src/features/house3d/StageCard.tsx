import { CloseIcon } from '../../components/icons'
import { formatDate } from '../../lib/format'
import { STAGE_COLORS } from './palette'
import { useElementUnits, useHouseStrings } from './strings'
import type { HouseStrings } from './strings'
import type { MappedStage, StagePart } from './types'
import { stageLabel } from '../../i18n/stageLabel'

export interface StageCounts { done: number; total: number }

const stateLabel = (t: HouseStrings, percent: number) => (percent >= 100 ? t.ready : percent > 0 ? t.working : t.notStarted)

/** Details of the selected stage; without one, a short hint and the overall count. */
export function StageCard({ stage, part, counts, doneStages, totalStages, onClose, hideHint = false }: {
  stage: MappedStage | null; part: StagePart | null; counts: StageCounts | null
  doneStages: number; totalStages: number; onClose: () => void
  /** compact model: one line («Завершено этапов N из M»), the chips are the hint */
  hideHint?: boolean
}) {
  const t = useHouseStrings()
  const elementUnits = useElementUnits()
  if (!stage || !part) return <div className="space-y-2 text-body text-on-inverse">
    <p className="font-medium text-on-inverse">{t.doneStages(doneStages, totalStages)}</p>
    {hideHint ? null : <p>{t.hint}</p>}
  </div>
  const color = STAGE_COLORS[part], percent = Math.round(stage.percent), unit = elementUnits[part]
  return <div className="space-y-3">
    {/* name and close button in separate columns: a long name wraps, it never runs under the × */}
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <h3 className="min-w-0 break-words pt-2.5 text-h3 font-medium leading-tight pointer-fine:pt-1" style={{ color }}>{stageLabel(stage.name)}</h3>
      <button type="button" onClick={onClose} aria-label={t.clearSelection}
        className="inline-flex size-12 shrink-0 items-center justify-center rounded-control border border-inverse-line text-on-inverse pointer-fine:size-9 hover:border-on-inverse focus-visible:outline-2 focus-visible:outline-on-inverse"><CloseIcon size={16} aria-hidden /></button>
    </div>
    <p className="flex items-baseline gap-2"><span className="font-mono text-figure font-medium tabular-nums text-on-inverse">{percent}%</span><span className="text-body text-on-inverse">{stateLabel(t, percent)}</span></p>
    <div className="h-2 overflow-hidden rounded-chip bg-inverse-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={stageLabel(stage.name)}>
      <div className="h-full transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${percent}%`, background: color }} />
    </div>
    {unit && counts ? <p className="text-body text-on-inverse">{unit}: <span className="font-mono font-medium tabular-nums text-on-inverse">{t.countOf(counts.done, counts.total)}</span></p> : null}
    {stage.updatedAt ? <p className="text-body text-on-inverse">{t.updated} {formatDate(stage.updatedAt)}</p> : null}
  </div>
}
