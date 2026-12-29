import { useEffect, useState } from 'react'
import { cx } from './cx'

const SHAPE = {
  card: 'h-40 rounded-card',
  row: 'h-16 rounded-control',
  tile: 'aspect-square rounded-control',
  header: 'h-10 w-2/3 rounded-control',
} as const

/** Placeholder block in the future size of the content (03 §0.2 `loading`), no jumps. */
export function Skeleton({ variant = 'row', className }: { variant?: keyof typeof SHAPE; className?: string }) {
  return <div aria-hidden="true" className={cx('animate-pulse bg-surface-2 motion-reduce:animate-none', SHAPE[variant], className)} />
}

/** A list loading: `rows` row skeletons in a `role="status"` with a spoken label. */
export function SkeletonRows({ label, rows = 3, slowText }: { label: string; rows?: number; /** Said in words after 4 s: grey boxes alone look like a broken page on a weak network. */ slowText?: string }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!slowText) return
    const id = setTimeout(() => setSlow(true), 4000)
    return () => clearTimeout(id)
  }, [slowText])
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} />)}
      {slow ? <p data-loading-slow className="m-0 text-field font-medium text-fg">{slowText}</p> : null}
    </div>
  )
}
