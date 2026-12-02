import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useHouseStrings } from './strings'

const Chevron = ({ back }: { back?: boolean }) => <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
  <path d={back ? 'M10 3 5 8l5 5' : 'M6 3l5 5-5 5'} />
</svg>

/**
 * One scrolling row of stage chips (compact model). The native scrollbar is hidden;
 * an edge that has more chips behind it fades out and carries an arrow button
 * (48 px on touch, 36 px with a mouse, reachable by Tab) that scrolls by most of the
 * visible width and says how many chips are hidden on that side («+3»).
 */
export function StageChipStrip({ label, children }: { label: string; children: ReactNode }) {
  const t = useHouseStrings()
  const strip = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: 0, end: 0 })
  const update = useCallback(() => {
    const el = strip.current
    if (!el) return
    // chips not fully visible on each side
    const box = el.getBoundingClientRect()
    let start = 0, end = 0
    for (const chip of Array.from(el.children)) {
      const r = chip.getBoundingClientRect()
      if (r.left < box.left - 1) start++
      else if (r.right > box.right + 1) end++
    }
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
  const arrow = 'inline-flex h-12 min-w-12 cursor-pointer items-center justify-center gap-0.5 rounded-control px-1.5 pointer-fine:h-9 pointer-fine:min-w-9 border border-inverse-line text-on-inverse hover:border-on-inverse focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-inverse'
  return <div className="relative">
    <div ref={strip} role="group" aria-label={label} className="house3d-chips flex gap-1.5 overflow-x-auto">{children}</div>
    {edges.start ? <div className="house3d-chip-edge house3d-chip-edge--start"><button type="button" aria-label={t.scrollBack(edges.start)} onClick={() => scroll(-1)} className={arrow} style={{ background: 'var(--house-bg)' }}><Chevron back /><span className="num font-mono" aria-hidden>+{edges.start}</span></button></div> : null}
    {edges.end ? <div className="house3d-chip-edge house3d-chip-edge--end"><button type="button" aria-label={t.scrollForward(edges.end)} onClick={() => scroll(1)} className={arrow} style={{ background: 'var(--house-bg)' }}><span className="num font-mono" aria-hidden>+{edges.end}</span><Chevron /></button></div> : null}
  </div>
}
