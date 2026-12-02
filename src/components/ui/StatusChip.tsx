import type { ReactNode } from 'react'
import { StatusIcon } from './StatusIcon'
import { STATUS_COLOR } from './statusKinds'
import type { StatusKind } from './statusKinds'
import { cx } from './cx'

interface StatusChipProps {
  kind: StatusKind
  /** The status word(s); always rendered — colour is never the only signal. */
  children: ReactNode
  className?: string
}

/**
 * Status chip: SVG shape + word. Word in `--fg`, status colour only on the icon
 * and the left edge (02-type §6.1). «Чертёж»: 1 px frame; the edge is solid,
 * except «ждёт проверки» (pending), whose edge is hatched.
 */
export function StatusChip({ kind, children, className }: StatusChipProps) {
  return (
    <span
      data-status={kind}
      className={cx(
        'relative inline-flex min-h-8 max-w-full items-center gap-2 overflow-hidden rounded-chip border border-line bg-surface py-1 pr-3 pl-3.5 text-body font-medium text-fg',
        className,
      )}
    >
      <span
        aria-hidden="true"
        data-edge={kind === 'pending' ? 'hatch' : 'solid'}
        className={cx('absolute inset-y-0 left-0 w-1.5', kind === 'pending' && 'hatch-pending')}
        style={kind === 'pending' ? undefined : { background: STATUS_COLOR[kind] }}
      />
      <StatusIcon kind={kind} />
      <span className="min-w-0">{children}</span>
    </span>
  )
}
