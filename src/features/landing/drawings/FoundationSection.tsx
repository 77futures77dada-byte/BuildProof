import { Dim, Level, Mark, Sheet } from './kit'
import { fill } from './hatch'

/** Strip foundation, cross-section. 1 unit = 10 mm; +0.00 = top of the foundation (as in the 3D model). */
export function FoundationSection({ label }: { label: string }) {
  return (
    <Sheet label={label} viewBox="0 0 320 230">
      {(h) => (
        <>
          {/* earth outside, below ground −0.15 */}
          <path fill={fill(h.earth)} stroke="none" d="M14 53H127V178H110V188H14Z" />
          <path className="ln" d="M14 53H127" />
          {/* floor slab inside, over XPS */}
          <rect className="ln" fill={fill(h.concrete)} x="165" y="38" width="140" height="12" />
          <rect className="ln" fill={fill(h.foam)} x="165" y="50" width="140" height="10" />
          {/* stem, footing, XPS on the stem, gravel bed */}
          <rect className="ln" fill={fill(h.concrete)} x="135" y="38" width="30" height="110" />
          <rect className="ln" fill={fill(h.concrete)} x="120" y="148" width="60" height="20" />
          <rect className="ln" fill={fill(h.foam)} x="127" y="50" width="8" height="98" />
          <path className="ln" d="M110 168V178H190V168" />
          <path className="th" strokeDasharray="1 3" d="M114 173H186" />
          {/* dimensions and levels */}
          <Dim a={{ x: 135, y: 38 }} b={{ x: 165, y: 38 }} text="300" offset={-16} />
          <Dim a={{ x: 120, y: 168 }} b={{ x: 180, y: 168 }} text="600" offset={30} />
          <Dim a={{ x: 120, y: 148 }} b={{ x: 120, y: 168 }} text="200" offset={16} />
          <Level x={238} y={38} text="+0.00" />
          <Level x={60} y={53} text="−0.15" side="left" />
          <Level x={196} y={168} text="−1.30" />
          <Mark at={{ x: 131, y: 110 }} to={{ x: 96, y: 110 }} n={1} />
          <Mark at={{ x: 150, y: 173 }} to={{ x: 112, y: 212 }} n={2} />
          <Mark at={{ x: 260, y: 55 }} to={{ x: 260, y: 92 }} n={3} />
        </>
      )}
    </Sheet>
  )
}
