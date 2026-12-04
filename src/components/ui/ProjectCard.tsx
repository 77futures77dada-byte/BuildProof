import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ProgressBar } from './ProgressBar'
import type { StatusKind } from './statusKinds'
import { cx } from './cx'

export interface ChipSpec {
  kind: StatusKind
  label: string
}

interface ProjectCardProps {
  to: string
  name: string
  subtitle?: string
  /**
   * The one main indicator of the card (review 2026-12): an issue badge or a status
   * chip. May hold its own link: it sits above the card link.
   */
  status?: ReactNode
  /** Readiness, shown small and grey with the bar: secondary to `status`. */
  percent?: number
  /** Secondary grey text next to the percent (e.g. freshness when an issue is the main signal). */
  meta?: ReactNode
  layout?: 'card' | 'row'
  loading?: boolean
  className?: string
}

/**
 * Project card (03 §4.1): name and address, ONE main indicator, then readiness in grey.
 * The name is the card link stretched over the whole card; a link inside `status`
 * (the issue badge) stays clickable on top of it. A table-like row from 1024 px.
 */
export function ProjectCard({ to, name, subtitle, status, percent, meta, layout = 'card', loading, className }: ProjectCardProps) {
  if (loading) {
    return <div aria-hidden="true" className={cx('h-40 animate-pulse rounded-card bg-surface motion-reduce:animate-none', className)} />
  }
  return (
    <article
      className={cx(
        'relative flex min-h-12 flex-col gap-3 rounded-card border border-line bg-surface p-4 lg:p-5 text-fg',
        'hover:border-line-strong hover:bg-surface-2 has-[[data-card-link]:active]:border-fg',
        layout === 'row' && 'lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1.5fr)] lg:items-center lg:gap-6',
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="m-0 text-h3 font-medium [overflow-wrap:anywhere]">
          <Link
            to={to}
            data-card-link=""
            className="text-fg no-underline outline-none after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:after:outline-3 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus"
          >
            {name}
          </Link>
        </h3>
        {subtitle ? <p className="m-0 text-body text-muted-strong [overflow-wrap:anywhere]">{subtitle}</p> : null}
      </div>
      {status ? <div className="relative z-10 flex flex-wrap items-start gap-2 lg:self-center">{status}</div> : null}
      {percent !== undefined ? (
        <div className="flex flex-col gap-2 text-muted-strong">
          <p className="m-0 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="num text-field font-medium">{Math.round(percent)}%</span>
            {meta ? <span className="text-body [overflow-wrap:anywhere]">{meta}</span> : null}
          </p>
          <ProgressBar value={percent} />
        </div>
      ) : null}
    </article>
  )
}
