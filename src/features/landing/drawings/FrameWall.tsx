import { Dim, Mark, Sheet } from './kit'
import { fill } from './hatch'

/** Timber-frame wall, horizontal section (outside at the top). 1 unit = 2.5 mm; studs 45×195 at 600 mm centres. */
export function FrameWall({ label }: { label: string }) {
  const studs = [40, 280] // left edges, 600 mm apart
  const wool = (x0: number, x1: number) => {
    // insulation symbol: a zigzag across the full stud depth
    let d = `M${x0} 60`
    for (let x = x0 + 8, up = false; x <= x1; x += 8, up = !up) d += `L${x} ${up ? 60 : 134}`
    return d
  }
  return (
    <Sheet label={label} viewBox="0 0 320 210">
      {(h) => (
        <>
          {/* cladding 20, battens 25 on 600, wind barrier */}
          <rect className="ln" fill={fill(h.wood)} x="10" y="32" width="300" height="8" />
          {[44, 164, 284].map((x) => <rect key={x} className="ln" x={x} y="40" width="14" height="10" />)}
          <path className="ln" d="M10 50H310" />
          <path className="th" strokeDasharray="6 3" d="M10 52H310" />
          {/* studs (timber section: diagonal cross) and insulation between them */}
          {studs.map((x) => (
            <g key={x}>
              <rect className="ln" x={x} y="52" width="18" height="84" />
              <path className="th" d={`M${x} 52L${x + 18} 136M${x + 18} 52L${x} 136`} />
            </g>
          ))}
          <path className="th" d={wool(58, 280)} />
          <path className="th" d={wool(10, 40)} />
          {/* vapour barrier (dashed) and gypsum board 12.5 */}
          <path className="th" strokeDasharray="6 3" d="M10 137H310" />
          <rect className="ln" x="10" y="138" width="300" height="5" />
          <Dim a={{ x: 49, y: 143 }} b={{ x: 289, y: 143 }} text="600" offset={26} />
          <Dim a={{ x: 298, y: 52 }} b={{ x: 298, y: 136 }} text="195" offset={-14} />
          <Mark at={{ x: 120, y: 36 }} to={{ x: 120, y: 14 }} n={1} />
          <Mark at={{ x: 230, y: 51 }} to={{ x: 230, y: 14 }} n={2} />
          <Mark at={{ x: 170, y: 100 }} to={{ x: 200, y: 100 }} n={3} />
          <Mark at={{ x: 100, y: 137 }} to={{ x: 100, y: 196 }} n={4} />
          <Mark at={{ x: 150, y: 141 }} to={{ x: 150, y: 196 }} n={5} />
        </>
      )}
    </Sheet>
  )
}
