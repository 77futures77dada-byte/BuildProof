import { useId, type ReactNode } from 'react'
import type { Hatches } from './hatch'

/**
 * Drawing kit for the landing illustrations: one line style (outline 1.5 px,
 * annotation 1 px, never scaled), colours only from tokens via landing.css
 * (`.dwg`), numbers in the mono face. Dimensions are millimetres, levels are
 * metres signed (+0.00), as on a construction drawing.
 */

type Pt = { x: number; y: number }

/** A drawing sheet: the SVG with a hatch library; children get the hatch ids. */
export function Sheet({ label, viewBox, children }: { label: string; viewBox: string; children: (h: Hatches) => ReactNode }) {
  const id = useId().replace(/:/g, '')
  const h: Hatches = { earth: `${id}-earth`, concrete: `${id}-concrete`, wood: `${id}-wood`, foam: `${id}-foam` }
  return (
    <svg className="dwg" viewBox={viewBox} role="img" aria-label={label} fontSize={11}>
      <defs>
        <pattern id={h.earth} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path className="hl" d="M0 0V8" />
        </pattern>
        <pattern id={h.concrete} width="10" height="10" patternUnits="userSpaceOnUse">
          <path className="hl" d="M2 3l2 -1.5M7 7.5l1.5 1M6 2.5h.1M2.5 8h.1" />
        </pattern>
        <pattern id={h.wood} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <path className="hl" d="M0 0V5" />
        </pattern>
        <pattern id={h.foam} width="6" height="6" patternUnits="userSpaceOnUse">
          <path className="hl" d="M0 6L6 0" />
        </pattern>
      </defs>
      {children(h)}
    </svg>
  )
}

/**
 * Dimension line between two points, shifted by `offset` along its normal, with
 * extension lines, 45° ticks and the value written along the line.
 */
export function Dim({ a, b, text, offset = 0, turn = 0 }: { a: Pt; b: Pt; text: string; offset?: number; /** extra text rotation (inside a turned group) */ turn?: number }) {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const d = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }
  const n = { x: -d.y, y: d.x }
  const p = { x: a.x + n.x * offset, y: a.y + n.y * offset }, q = { x: b.x + n.x * offset, y: b.y + n.y * offset }
  const tick = (c: Pt) => `M${c.x - (d.x + n.x) * 3.5} ${c.y - (d.y + n.y) * 3.5}L${c.x + (d.x + n.x) * 3.5} ${c.y + (d.y + n.y) * 3.5}`
  const ext = (from: Pt, to: Pt) => (offset ? `M${from.x + n.x * Math.sign(offset) * 2} ${from.y + n.y * Math.sign(offset) * 2}L${to.x + n.x * Math.sign(offset) * 3} ${to.y + n.y * Math.sign(offset) * 3}` : '')
  let angle = Math.atan2(d.y, d.x) * 180 / Math.PI
  if (angle > 90) angle -= 180
  if (angle <= -90) angle += 180
  if (angle === 90) angle = -90 // vertical: read bottom to top
  // write on the "upper" side of the line (or the left side of a vertical one)
  const up = Math.abs(angle) === 90 ? { x: -1, y: 0 } : (n.y < 0 ? n : { x: -n.x, y: -n.y })
  const m = { x: (p.x + q.x) / 2 + up.x * 4, y: (p.y + q.y) / 2 + up.y * 4 }
  return (
    <g>
      <path className="an" d={`${ext(a, p)}${ext(b, q)}M${p.x - d.x * 4} ${p.y - d.y * 4}L${q.x + d.x * 4} ${q.y + d.y * 4}`} />
      <path className="tk" d={`${tick(p)}${tick(q)}`} />
      <text x={m.x} y={m.y} textAnchor="middle" transform={`rotate(${angle + turn} ${m.x} ${m.y})`}>{text}</text>
    </g>
  )
}

/** Level mark: ▽ standing on the line, the level written above it. */
export function Level({ x, y, text, side = 'right' }: { x: number; y: number; text: string; side?: 'left' | 'right' }) {
  const s = side === 'right' ? 1 : -1
  return (
    <g>
      <path className="an" d={`M${x - 6 * s} ${y}H${x + 42 * s}`} />
      <path className="an" d={`M${x - 4} ${y - 6}h8l-4 6z`} />
      <text x={x + 6 * s} y={y - 4} textAnchor={side === 'right' ? 'start' : 'end'}>{text}</text>
    </g>
  )
}

/** Numbered callout: a tick on the part, a leader, the number in a circle (explained in the legend under the drawing). */
export function Mark({ at, to, n }: { at: Pt; to: Pt; n: number }) {
  const len = Math.hypot(to.x - at.x, to.y - at.y) || 1
  const end = { x: to.x - (to.x - at.x) / len * 7, y: to.y - (to.y - at.y) / len * 7 }
  return (
    <g className="mk">
      <path className="an" d={`M${at.x} ${at.y}L${end.x} ${end.y}`} />
      <circle className="dot" cx={at.x} cy={at.y} r="1.6" />
      <circle cx={to.x} cy={to.y} r="7" />
      <text x={to.x} y={to.y + 3.6} textAnchor="middle" fontSize={10}>{n}</text>
    </g>
  )
}
