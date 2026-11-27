import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useHouseStrings } from './strings'

const Chevron = ({ back }: { back?: boolean }) => <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
  <path d={back ? 'M10 3 5 8l5 5' : 'M6 3l5 5-5 5'} />
</svg>

/**
 * One scrolling row of stage chips (compact model). The native scrollbar is hidden;
 * an edge that has more chips behind it fades out and carries an arrow button
 * (48 px on touch, 36 px with a mouse) that scrolls by most of the visible width.
 */
export function StageChipStrip({ label, children }: { label: string; children: ReactNode }) {
  const t = useHouseStrings()
  const strip = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: false, end: false })
  const update = useCallback(() => {
    const el = strip.current
    if (!el) return
    const start = el.scrollLeft > 1, end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setEdges(prev => (prev.start === start && prev.end === end ? prev : { start, end }))
  }, [])
  useEffect(() => {
    const el = strip.current
    if (!el) return
    update()
    const observer = new ResizeObserver(update); observer.observe(el)
    el.addEventListener('scroll', update, { passive: true })
    return () => { observer.disconnect(); el.removeEventListener('scroll', update) }
  }, [update])
  const scroll = (direction: -1 | 1) => strip.current?.scrollBy({ left: direction * strip.current.clientWidth * .7 })
  const arrow = 'inline-flex size-12 cursor-pointer items-center justify-center rounded-control border border-inverse-line text-on-inverse pointer-fine:size-9 hover:border-on-inverse focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-inverse'
  return <div className="relative">
    <div ref={strip} role="group" aria-label={label} className="house3d-chips flex gap-1.5 overflow-x-auto">{children}</div>
    {edges.start ? <div className="house3d-chip-edge house3d-chip-edge--start"><button type="button" tabIndex={-1} aria-label={t.scrollBack} onClick={() => scroll(-1)} className={arrow} style={{ background: 'var(--house-bg)' }}><Chevron back /></button></div> : null}
    {edges.end ? <div className="house3d-chip-edge house3d-chip-edge--end"><button type="button" tabIndex={-1} aria-label={t.scrollForward} onClick={() => scroll(1)} className={arrow} style={{ background: 'var(--house-bg)' }}><Chevron /></button></div> : null}
  </div>
}
