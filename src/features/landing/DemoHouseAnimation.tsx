import type { CSSProperties } from 'react'
import type { LandingCopy } from './copy'

/**
 * The demo object «Выру, Юри 8» as a front elevation that draws itself stage
 * by stage (foundation, frame, roof to 60%, windows 2 of 5 = 40%) — the same
 * figures as the app screenshot. Pure SVG + CSS (`.lp .anim` in landing.css);
 * with prefers-reduced-motion the final state is shown at once.
 * Scale 1 m = 20 units: +0.00 at y 220, +3.00 at 160, +6.00 at 100, +8.80 at 44.
 */
const Y = (m: number) => 220 - m * 20
const X = (m: number) => 180 + m * 20

const FOUNDATION = `M${X(-5.3)} ${Y(0)}H${X(5.3)}V${Y(-0.4)}H${X(-5.3)}Z`
const FRAME = [-5, -2.5, 0, 2.5, 5].map((x) => `M${X(x)} ${Y(0)}V${Y(6)}`).join('') + [3, 6].map((y) => `M${X(-5)} ${Y(y)}H${X(5)}`).join('')
const ROOF = `M${X(-5.5)} ${Y(6)}H${X(5.5)}` + [-5.5, -2.5, 0, 2.5, 5.5].map((x) => `M${X(x)} ${Y(6)}V${Y(8.8)}`).join('') + `M${X(-5.5)} ${Y(8.8)}H${X(5.5)}`
const win = (cx: number, sill: number) => `M${X(cx - 0.6)} ${Y(sill)}h24v-28h-24z`
const WINDOWS = [win(-3.6, 0.9), win(-1.8, 0.9), win(3.6, 0.9), win(-3.6, 3.9), win(3.6, 3.9)]
const DOOR = `M${X(-0.5)} ${Y(0)}V${Y(2.1)}h20V${Y(0)}`
const LEVELS: [number, string][] = [[0, '+0.00'], [3, '+3.00'], [6, '+6.00'], [8.8, '+8.80']]

/** `--at` = start, in seconds of the 10 s loop; `--to` = dash offset at the end (0 = fully drawn). */
const step = (at: number, to = 0) => ({ '--at': `${at}s`, '--to': to }) as CSSProperties

export function DemoHouseAnimation({ copy }: { copy: LandingCopy }) {
  const h = copy.hero
  const percents = [100, 100, 60, 40]
  return (
    <figure className="anim">
      <svg viewBox="0 0 360 250" role="img" aria-label={h.animLabel} fontSize={11}>
        {/* «Демо-объект» stamp in the sheet corner: stays on any crop of the picture */}
        <g className="stamp">
          <rect x="246" y="6" width="108" height="22" />
          <text x="300" y="21" textAnchor="middle">{h.demoTag.toUpperCase()}</text>
        </g>
        {/* the whole house, faint: not built yet */}
        <g className="ghost">
          <path d={FOUNDATION} />
          <path d={FRAME} />
          <path d={ROOF} />
          {WINDOWS.map((d) => <path key={d} d={d} />)}
          <path d={DOOR} />
        </g>
        <path className="grow" pathLength={1} d={FOUNDATION} style={step(0)} />
        <path className="grow" pathLength={1} d={FRAME} style={step(1)} />
        <path className="grow" pathLength={1} d={ROOF} style={step(3, 0.4)} />
        {WINDOWS.slice(0, 2).map((d, i) => <path key={d} className="grow" pathLength={1} d={d} style={step(5 + i * 0.6)} />)}
        {LEVELS.map(([m, text]) => (
          <g key={text} className="lvl">
            <path d={`M22 ${Y(m)}H${X(-5.3) - 4}`} strokeDasharray={m ? '4 3' : undefined} />
            <path d={`M62 ${Y(m) - 6}h8l-4 6z`} />
            <text x="58" y={Y(m) - 4} textAnchor="end">{text}</text>
          </g>
        ))}
        <g className="dimline">
          <path d={`M${X(-5)} ${Y(-0.4) + 4}v14M${X(5)} ${Y(-0.4) + 4}v14M${X(-5) - 4} ${Y(-0.4) + 14}H${X(5) + 4}`} />
          <path d={`M${X(-5) - 3.5} ${Y(-0.4) + 17.5}l7 -7M${X(5) - 3.5} ${Y(-0.4) + 17.5}l7 -7`} />
          <text x={X(0)} y={Y(-0.4) + 10} textAnchor="middle">10 000</text>
        </g>
      </svg>
      <ol className="anim-stages">
        {h.animStages.map((name, i) => (
          <li key={name} style={step([0, 1, 3, 5][i])}>
            {name} <span className="num">{percents[i]}%</span>
          </li>
        ))}
      </ol>
      <figcaption>
        <span className="demo-tag">{h.demoTag}</span> {h.animCaption}
      </figcaption>
    </figure>
  )
}
