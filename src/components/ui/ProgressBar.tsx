import { useTranslation } from 'react-i18next'
import { cx } from './cx'

interface ProgressBarProps {
  /** 0..100; values outside the range are clamped. */
  value: number
  /** Optional second mark «с учётом ждущих проверки» (k15-on), 0..100. */
  withPending?: number
  thickness?: 'thin' | 'thick'
  /** Accessible name, e.g. the stage name. */
  label?: string
  className?: string
  /** Writes «порог проверки +25» under the review-threshold mark (default: thick bars). */
  thresholdLabel?: boolean
  /**
   * Draw the review-threshold mark at all (default true). Off for the client:
   * the threshold is a jump size for the people who check reports, not a level
   * of the stage (persona audit 4.4).
   */
  threshold?: boolean
}

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)))

/** Ruler ticks: short every 10 %, long and heavier every 25 %; 25 % is the review threshold. */
const TICKS = [10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90]
const REVIEW_THRESHOLD = 25

/**
 * Readiness bar as a drawing ruler («Чертёж»): a 1 px frame, solid `--fg` fill,
 * hatched «ждёт проверки» segment, ticks under the scale (10 % short and thin, 25/50/75 long
 * and 2 px). The review threshold (25 %) crosses the scale and ends in a triangle under it —
 * a shape, not only a colour — with «порог проверки +25» written under it on thick bars.
 * `threshold={false}` (client page) draws a plain ruler.
 */
export function ProgressBar({ value, withPending, thickness = 'thin', label, className, thresholdLabel, threshold: showThreshold = true }: ProgressBarProps) {
  const { t: tr } = useTranslation()
  const pct = clamp(value)
  const pending = withPending === undefined ? undefined : clamp(withPending)
  const thick = thickness === 'thick'
  const writeThreshold = showThreshold && (thresholdLabel ?? thick)
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      data-ruler=""
      className={cx('relative w-full', className)}
    >
      <div className={cx('relative w-full', thick ? 'pb-2.5' : 'pb-2')}>
        <div className={cx('relative w-full overflow-hidden rounded-[1px] border border-line-strong bg-page', thick ? 'h-3' : 'h-2')}>
          {pending !== undefined && pending > pct ? (
            <div aria-hidden="true" data-pending="" className="hatch-pending absolute inset-y-0 left-0" style={{ width: `${pending}%` }} />
          ) : null}
          <div
            className="relative h-full bg-fg transition-[width] duration-300 motion-reduce:transition-none"
            // a visible sliver for any non-zero progress; only a true 0% is empty
            style={{ width: `${pct}%`, minWidth: pct > 0 ? '2px' : undefined }}
          />
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 top-0">
          {TICKS.map((t) => {
            const long = t % 25 === 0
            const threshold = showThreshold && t === REVIEW_THRESHOLD
            if (threshold) {
              return (
                <span key={t} data-tick={t} className="absolute inset-y-0 -translate-x-1/2" style={{ left: `${t}%` }}>
                  {/* crosses the scale, ends in a triangle pointing at it */}
                  <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-pending" />
                  <span data-threshold-mark="" className="absolute bottom-0 left-1/2 h-2 w-2.5 -translate-x-1/2 bg-pending [clip-path:polygon(50%_0,100%_100%,0_100%)]" />
                </span>
              )
            }
            return (
              <span
                key={t}
                data-tick={t}
                className={cx('absolute bottom-0 -translate-x-1/2', long ? cx('w-0.5 bg-muted-strong', thick ? 'h-2.5' : 'h-2') : 'h-1.5 w-px bg-line-strong')}
                style={{ left: `${t}%` }}
              />
            )
          })}
        </div>
      </div>
      {writeThreshold ? (
        <span aria-hidden="true" className="relative block h-6 lg:h-5">
          {/* starts at the mark and runs right, so a long word never leaves the bar */}
          <span className="absolute top-0 -translate-x-1 whitespace-nowrap text-body leading-none text-pending lg:text-meta" style={{ left: `${REVIEW_THRESHOLD}%` }}>
            {tr('progress.thresholdLabel', { jump: REVIEW_THRESHOLD })}
          </span>
        </span>
      ) : null}
    </div>
  )
}
