import { useId } from 'react'
import type { LandingCopy } from './copy'

/**
 * «Памятка»: three drawn steps of one report on the demo object, right before
 * the final call to action — photo and percent from the phone, the owner's check
 * (stamp «ПРОВЕРЕНО ✓», hatching «ждёт проверки»), the client seeing only what is
 * checked. One row on desktop, a column on the phone (`.flow` in landing.css).
 * Figures match the demo screenshots: roof 60 % accepted, windows 40 → 80 % waiting.
 */
export function ReportFlowSection({ copy }: { copy: LandingCopy }) {
  const c = copy.flow
  const l = c.labels
  const hatch = `${useId().replace(/:/g, '')}-hatch`
  const pics = [
    // 1 — phone: photo, stage, percent, send
    <svg key="phone" viewBox="0 0 300 190" role="img" aria-label={c.steps[0].aria} fontSize={12}>
      <rect className="ln" x="96" y="6" width="108" height="178" rx="4" />
      <path className="th" d="M136 16h28" />
      <rect className="th" x="108" y="28" width="84" height="62" />
      <path className="th" d="M108 90l22-26 16 14 16-24 30 36" />
      <text x="108" y="108">{l.roof}</text>
      <path className="th" d="M108 122h84M108 118v8M129 120v4M150 118v8M171 120v4M192 118v8" />
      <path className="ln" d="M108 122h50" />
      <text className="fig" x="108" y="141">60%</text>
      <rect className="ln" x="108" y="152" width="84" height="22" rx="2" />
      <text x="150" y="167" textAnchor="middle">{l.send}</text>
      <path className="th" strokeDasharray="3 3" d="M24 58h70" />
      <text className="fig" x="24" y="50">{l.photos}</text>
    </svg>,
    // 2 — owner's sheet: accepted with a stamp, a big jump hatched and waiting
    <svg key="check" viewBox="0 0 300 190" role="img" aria-label={c.steps[1].aria} fontSize={12}>
      <defs>
        <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path className="hatch" d="M0 0V6" />
        </pattern>
      </defs>
      <rect className="ln" x="10" y="6" width="280" height="178" rx="2" />
      <path className="th" d="M10 30h280" />
      <text x="22" y="23">{l.reports}</text>
      <text x="22" y="60">{l.roof}</text>
      <rect className="th" x="90" y="51" width="64" height="10" />
      <rect className="ok" x="90" y="51" width="38" height="10" />
      <text className="fig" x="160" y="60">60%</text>
      <g className="stamp" transform="rotate(-6 243 56)" fontSize={10}>
        <rect x="200" y="44" width="86" height="24" rx="2" />
        <text x="243" y="60" textAnchor="middle">{l.checked}</text>
      </g>
      <path className="th" d="M22 82h256" />
      <text x="22" y="108">{l.windows}</text>
      <rect className="th" x="90" y="99" width="64" height="10" />
      <rect className="pend" x="90" y="99" width="51" height="10" fill={`url(#${hatch})`} />
      <text className="fig" x="160" y="108">40 → 80%</text>
      <text className="warn" x="22" y="132">○ {l.pending}</text>
      <path className="th" d="M22 146h256" />
      <rect className="ln" x="182" y="154" width="96" height="24" rx="2" />
      <text x="230" y="170" textAnchor="middle">{l.confirm}</text>
    </svg>,
    // 3 — client's read-only page: the checked stage only
    <svg key="client" viewBox="0 0 300 190" role="img" aria-label={c.steps[2].aria} fontSize={12}>
      <text x="10" y="18">{l.client}</text>
      <path className="ln" d="M60 92Q150 30 240 92Q150 154 60 92Z" />
      <circle className="ln" cx="150" cy="92" r="20" />
      <circle className="ln" cx="150" cy="92" r="7" />
      <text x="10" y="164">{l.roof}</text>
      <rect className="ok" x="96" y="155" width="80" height="10" />
      <text className="fig" x="184" y="164">60% ✓</text>
      <text x="10" y="184">{l.windows}</text>
      <rect className="th" x="96" y="175" width="80" height="10" strokeDasharray="3 3" />
      <text x="184" y="184">{l.hidden}</text>
    </svg>,
  ]
  return (
    <section className="sec flow" id="flow" aria-labelledby="flow-title">
      <div className="in">
        <div className="flow-head">
          <div>
            <div className="eyebrow">{c.eyebrow}</div>
            <h2 id="flow-title">{c.title}</h2>
          </div>
          <p className="flow-object">
            <span className="demo-tag">{copy.hero.demoTag}</span> {c.object}
          </p>
        </div>
        <ol className="flow-steps">
          {c.steps.map((step, i) => (
            <li key={step.title}>
              <div className="flow-no">
                <span className="num">{String(i + 1).padStart(2, '0')}</span>
              </div>
              {pics[i]}
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
        <p className="flow-note">{c.note}</p>
      </div>
    </section>
  )
}
