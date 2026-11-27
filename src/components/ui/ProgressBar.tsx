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
}

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)))

/** Ruler ticks: short every 10 %, long every 25 %; 25 % is the review threshold. */
const TICKS = [10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90]
const REVIEW_THRESHOLD = 25

/**
 * Readiness bar as a drawing ruler («Чертёж»): a 1 px frame, solid `--fg` fill,
 * hatched «ждёт проверки» segment, ticks under the scale (10 % short, 25 % long).
 * The review threshold (25 %) tick crosses the scale so it reads at a glance.
 */
export function ProgressBar({ value, withPending, thickness = 'thin', label, className }: ProgressBarProps) {
  const pct = clamp(value)
  const pending = withPending === undefined ? undefined : clamp(withPending)
  const thick = thickness === 'thick'
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      data-ruler=""
      className={cx('relative w-full', thick ? 'pb-2' : 'pb-1.5', className)}
    >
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
          const threshold = t === REVIEW_THRESHOLD
          return (
            <span
              key={t}
              data-tick={t}
              className={cx(
                'absolute bottom-0',
                threshold
                  ? 'top-0 w-0.5 -translate-x-px bg-pending'
                  : cx('w-px bg-line-strong', long ? (thick ? 'h-2' : 'h-1.5') : 'h-1'),
              )}
              style={{ left: `${t}%` }}
            />
          )
        })}
      </div>
    </div>
  )
}
