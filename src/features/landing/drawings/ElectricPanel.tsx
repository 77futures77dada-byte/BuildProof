import { Dim, Mark, Sheet } from './kit'

/** Distribution board, front view with the door off. 1 unit = 2.4 mm; one DIN module = 18 mm = 7.5 units. */
export function ElectricPanel({ label }: { label: string }) {
  const M = 7.5
  const device = (x: number, y: number, modules: number, key: string) => (
    <g key={key}>
      <rect className="ln" x={x} y={y} width={modules * M} height="34" />
      <rect className="th" x={x + modules * M / 2 - 2} y={y + 12} width="4" height="9" />
    </g>
  )
  // row 1: main switch (3 modules), RCD (4), six breakers; row 2: twelve breakers
  const row1 = [device(102, 58, 3, 'qs'), device(127, 58, 4, 'rcd'), ...Array.from({ length: 6 }, (_, i) => device(160 + i * M, 58, 1, `a${i}`))]
  const row2 = Array.from({ length: 12 }, (_, i) => device(115 + i * M, 128, 1, `b${i}`))
  return (
    // the width dimension «360» sits above the board's top edge (y 20): 10 units of room above y 0 keep it whole
    <Sheet label={label} viewBox="0 -10 320 260">
      {() => (
        <>
          <rect className="ln" x="85" y="20" width="150" height="200" />
          <rect className="th" x="93" y="28" width="134" height="184" />
          {/* DIN rails behind the devices */}
          <path className="th" d="M97 75H223M97 145H223" />
          {row1}
          {row2}
          {/* neutral and earth bars, cable entry */}
          <path className="ln" d="M110 186H160M170 186H210" />
          {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} className="th" d={`M${113 + i * 8} 183v6M${173 + i * 7} 183v6`} />)}
          <path className="th" strokeDasharray="4 3" d="M150 220V236M160 220V236M170 220V236" />
          <Dim a={{ x: 85, y: 20 }} b={{ x: 235, y: 20 }} text="360" offset={-10} />
          <Dim a={{ x: 235, y: 20 }} b={{ x: 235, y: 220 }} text="480" offset={-16} />
          <Mark at={{ x: 113, y: 62 }} to={{ x: 60, y: 50 }} n={1} />
          <Mark at={{ x: 142, y: 62 }} to={{ x: 60, y: 92 }} n={2} />
          <Mark at={{ x: 120, y: 160 }} to={{ x: 60, y: 160 }} n={3} />
          <Mark at={{ x: 190, y: 186 }} to={{ x: 266, y: 196 }} n={4} />
        </>
      )}
    </Sheet>
  )
}
