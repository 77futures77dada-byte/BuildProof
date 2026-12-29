import { useTranslation } from 'react-i18next'
import { ProgressBar } from '../ui'
import { CameraIcon } from '../icons'

interface LinkStageRowProps {
  name: string
  percent: number
  /** Opens the report form with this stage chosen. Omit when the object takes no reports. */
  onOpen?: () => void
  /** Opens the phone camera at once; the photo lands in the form of this stage. */
  onCamera?: () => void
}

/** Stage of the worker page: large figure, whole row opens the report, camera button starts with the photo. */
export function LinkStageRow({ name, percent, onOpen, onCamera }: LinkStageRowProps) {
  const { t } = useTranslation()
  const pct = Math.round(percent)
  const body = (
    <>
      <span className="flex w-full items-baseline justify-between gap-3">
        <span className="min-w-0 text-h3 [overflow-wrap:anywhere]">{name}</span>
        <span className="num shrink-0 text-h2">{pct}%</span>
      </span>
      <ProgressBar value={pct} />
    </>
  )
  return (
    <li className="flex list-none items-center gap-3 border-b border-line py-2 last:border-b-0">
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className="flex min-h-16 min-w-0 flex-1 flex-col justify-center gap-2 rounded-control py-1 text-left text-fg transition-colors duration-100 hover:bg-surface active:bg-surface-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none"
        >
          {body}
        </button>
      ) : <div className="flex min-h-16 min-w-0 flex-1 flex-col justify-center gap-2 py-1">{body}</div>}
      {onCamera ? (
        <button
          type="button"
          data-stage-camera
          onClick={onCamera}
          aria-label={t('workerLink.photoFor', { stage: name })}
          className="inline-flex size-16 shrink-0 items-center justify-center rounded-control border border-line-strong bg-page text-fg transition duration-100 hover:bg-surface active:scale-95 active:bg-surface-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none motion-reduce:active:scale-100"
        >
          <CameraIcon size={30} />
        </button>
      ) : null}
    </li>
  )
}
