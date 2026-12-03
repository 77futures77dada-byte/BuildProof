import { cx } from './cx'

interface ProgressBarProps {
  /** 0..100; values outside the range are clamped. */
  value: number
  /** Optional second mark «с учётом ждущих проверки» (k15-on), 0..100. */
  withPending?: number
  /** Accessible name, e.g. the stage name. */
  label?: string
  className?: string
}

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)))

/**
 * Readiness bar: one style and one thickness everywhere in the app (review 2026-12).
 * An 8 px rounded track in `--line`, a solid `--fg` fill, the hatched «ждёт проверки»
 * segment behind it. No frame, no ruler ticks, no threshold triangle: the figure
 * next to the bar carries the number, the bar only shows how far.
 */
export function ProgressBar({ value, withPending, label, className }: ProgressBarProps) {
  const pct = clamp(value)
  const pending = withPending === undefined ? undefined : clamp(withPending)
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      data-bar=""
      className={cx('relative h-2 w-full overflow-hidden rounded-chip bg-line', className)}
    >
      {pending !== undefined && pending > pct ? (
        <div aria-hidden="true" data-pending="" className="hatch-pending absolute inset-y-0 left-0" style={{ width: `${pending}%` }} />
      ) : null}
      <div
        className="relative h-full rounded-chip bg-fg transition-[width] duration-300 motion-reduce:transition-none"
        // a visible sliver for any non-zero progress; only a true 0% is empty
        style={{ width: `${pct}%`, minWidth: pct > 0 ? '4px' : undefined }}
      />
    </div>
  )
}
