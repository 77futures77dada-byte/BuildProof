import { Dim, Level, Mark, Sheet } from './kit'
import { fill } from './hatch'

/** Window sill junction, vertical section (outside on the left). 1 unit = 2.5 mm; sill at +0.90 as in the 3D model. */
export function WindowNode({ label }: { label: string }) {
  let wool = 'M64 140'
  for (let y = 146, right = true; y <= 214; y += 8, right = !right) wool += `L${right ? 156 : 64} ${y}`
  return (
    <Sheet label={label} viewBox="0 0 320 240">
      {(h) => (
        <>
          {/* wall under the opening: cladding, insulated frame, gypsum */}
          <path className="ln" d="M60 220V136H160V220" />
          <path className="th" d={wool} />
          {/* window: frame profile, glazing unit (two panes on a spacer) */}
          <rect className="ln" x="92" y="112" width="28" height="18" />
          <path className="ln" d="M100 30V112M112 30V112" />
          <rect className="ln" fill={fill(h.wood)} x="100" y="104" width="12" height="8" />
          {/* foam in the gap, outer tape, inner vapour tape */}
          <rect className="ln" fill={fill(h.foam)} x="92" y="130" width="28" height="6" />
          <rect className="ln" x="88" y="128" width="4" height="8" />
          <path className="ln" strokeDasharray="2 2" d="M121 128V138H128" />
          {/* outside sill with a drip, inside sill board */}
          <path className="ln" d="M92 127L42 140V147" />
          <rect className="ln" x="120" y="124" width="72" height="5" />
          <Dim a={{ x: 92, y: 30 }} b={{ x: 120, y: 30 }} text="70" offset={-14} />
          <Dim a={{ x: 60, y: 220 }} b={{ x: 160, y: 220 }} text="250" offset={10} />
          <Level x={200} y={124} text="+0.90" />
          <Mark at={{ x: 60, y: 135 }} to={{ x: 26, y: 168 }} n={1} />
          <Mark at={{ x: 89, y: 131 }} to={{ x: 54, y: 104 }} n={2} />
          <Mark at={{ x: 106, y: 133 }} to={{ x: 180, y: 170 }} n={3} />
          <Mark at={{ x: 124, y: 136 }} to={{ x: 210, y: 150 }} n={4} />
          <Mark at={{ x: 180, y: 126 }} to={{ x: 236, y: 96 }} n={5} />
          <Mark at={{ x: 106, y: 70 }} to={{ x: 150, y: 70 }} n={6} />
        </>
      )}
    </Sheet>
  )
}
