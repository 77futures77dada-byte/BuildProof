import { Dim, Level, Mark, Sheet } from './kit'
import { fill } from './hatch'

/** Gable rafter pair over a 7 000 mm span, 2 800 mm rise (the 3D model's roof). 1 unit = 28 mm. */
export function RafterSystem({ label }: { label: string }) {
  // wall plates at x 35 / 285 on +6.00 (y 150), ridge +8.80 (y 50)
  const L = { x: 35, y: 150 }, R = { x: 285, y: 150 }, top = { x: 160, y: 50 }
  const slope = Math.hypot(top.x - L.x, top.y - L.y)
  const u = { x: (top.x - L.x) / slope, y: (top.y - L.y) / slope } // up the left slope
  const depth = 7 // 200 mm rafter
  const over = 18 // 500 mm eave overhang
  const rafter = (side: 1 | -1) => {
    const base = side === 1 ? L : R
    const dir = { x: u.x * side, y: u.y }
    const nx = side * dir.y, ny = -side * dir.x // outward (upper) normal of this slope
    const a = { x: base.x - dir.x * over, y: base.y - dir.y * over }
    const b = top
    return `M${a.x} ${a.y}L${b.x} ${b.y}M${a.x + nx * depth} ${a.y + ny * depth}L${b.x + nx * depth} ${b.y + ny * depth}M${a.x} ${a.y}l${nx * depth} ${ny * depth}`
  }
  const tie = 104 // collar tie height
  const at = (side: 1 | -1, y: number) => side === 1 ? L.x + (L.y - y) / -u.y * u.x : R.x - (R.y - y) / -u.y * u.x
  return (
    <Sheet label={label} viewBox="0 0 320 220">
      {(h) => (
        <>
          <path className="ln" d={rafter(1)} />
          <path className="ln" d={rafter(-1)} />
          {/* ridge board, collar tie, wall plates on the wall tops */}
          <rect className="ln" fill={fill(h.wood)} x={top.x - 3} y={top.y - 2} width="6" height="12" />
          <rect className="ln" x={at(1, tie)} y={tie} width={at(-1, tie) - at(1, tie)} height="6" />
          <rect className="ln" fill={fill(h.wood)} x={L.x - 3} y={L.y} width="6" height="6" />
          <rect className="ln" fill={fill(h.wood)} x={R.x - 3} y={R.y} width="6" height="6" />
          <path className="ln" d={`M${L.x - 5} ${L.y + 6}V196M${L.x + 5} ${L.y + 6}V196M${R.x - 5} ${R.y + 6}V196M${R.x + 5} ${R.y + 6}V196`} />
          <Dim a={{ x: L.x, y: 196 }} b={{ x: R.x, y: 196 }} text="7 000" offset={10} />
          <Dim a={{ x: 300, y: top.y }} b={{ x: 300, y: L.y }} text="2 800" offset={-4} />
          <Level x={top.x + 14} y={top.y} text="+8.80" />
          <Level x={R.x + 6} y={L.y + 22} text="+6.00" side="left" />
          <path className="an" strokeDasharray="4 3" d={`M${R.x + 6} ${L.y}V${L.y + 22}`} />
          <Mark at={{ x: 100, y: 101 }} to={{ x: 66, y: 76 }} n={1} />
          <Mark at={{ x: 200, y: tie + 3 }} to={{ x: 224, y: 128 }} n={2} />
          <Mark at={{ x: top.x, y: top.y + 4 }} to={{ x: 126, y: 30 }} n={3} />
          <Mark at={{ x: L.x, y: L.y + 3 }} to={{ x: 16, y: 176 }} n={4} />
        </>
      )}
    </Sheet>
  )
}
