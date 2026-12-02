import { Dim, Mark, Sheet } from './kit'
import { fill } from './hatch'

/**
 * Roof build-up, section along the slope between two rafters, pitch 39°
 * (2 800 mm rise over 3 500 mm, the 3D model's roof). Drawn flat and turned;
 * 1 unit = 2.5 mm across the layers.
 */
const PITCH = 39
const O = { x: 84, y: 248 } // eave end of the lining, the pivot
const rot = (x: number, y: number) => {
  const a = -PITCH * Math.PI / 180
  return { x: O.x + x * Math.cos(a) - y * Math.sin(a), y: O.y + x * Math.sin(a) + y * Math.cos(a) }
}

export function RoofPie({ label }: { label: string }) {
  // local frame: x along the slope (0..230), y up from the lining is negative
  let tile = 'M0 -112'
  for (let x = 0; x < 230; x += 23) tile += `q5.75 -6 11.5 0t11.5 0`
  let wool = 'M10 -9'
  for (let x = 18, up = true; x <= 226; x += 8, up = !up) wool += `L${x} ${up ? -87 : -9}`
  const eave = rot(0, 0)
  return (
    <Sheet label={label} viewBox="0 0 320 262">
      {(h) => (
        <>
          <g transform={`translate(${O.x} ${O.y}) rotate(${-PITCH})`}>
            {/* lining 12, vapour barrier, insulation 200, membrane, counter-batten 50, battens 25, metal tile */}
            <rect className="ln" x="0" y="-5" width="230" height="5" />
            <path className="th" strokeDasharray="6 3" d="M0 -7H230" />
            <path className="th" d={wool} />
            <path className="ln" d="M0 -88H230M0 -8H230" />
            <path className="th" strokeDasharray="6 3" d="M0 -89H230" />
            <rect className="ln" fill={fill(h.wood)} x="0" y="-100" width="230" height="10" />
            {[14, 74, 134, 194].map((x) => <rect key={x} className="ln" x={x} y="-110" width="14" height="10" />)}
            <path className="ln" d={tile} />
            <Dim a={{ x: 230, y: -88 }} b={{ x: 230, y: -8 }} text="200" offset={-12} turn={180} />
          </g>
          {/* horizontal reference and the pitch angle at the eave */}
          <path className="an" d={`M${eave.x} ${eave.y}H${eave.x + 90}`} />
          <path className="an" d={`M${eave.x + 70} ${eave.y}A70 70 0 0 0 ${rot(70, 0).x} ${rot(70, 0).y}`} />
          <text x={eave.x + 76} y={eave.y - 18}>39°</text>
          <Mark at={rot(60, -114)} to={{ x: rot(60, -114).x - 26, y: rot(60, -114).y - 18 }} n={1} />
          <Mark at={rot(141, -105)} to={{ x: rot(141, -105).x - 26, y: rot(141, -105).y - 18 }} n={2} />
          <Mark at={rot(110, -95)} to={{ x: 300, y: 96 }} n={3} />
          <Mark at={rot(100, -89)} to={{ x: 300, y: 124 }} n={4} />
          <Mark at={rot(124, -48)} to={{ x: 300, y: 152 }} n={5} />
          <Mark at={rot(150, -7)} to={{ x: 300, y: 180 }} n={6} />
          <Mark at={rot(176, -3)} to={{ x: 300, y: 208 }} n={7} />
        </>
      )}
    </Sheet>
  )
}
