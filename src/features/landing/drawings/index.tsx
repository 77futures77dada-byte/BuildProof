import type { LandingCopy } from '../copy'
import { DRAWINGS } from './list'

/**
 * «Этапы на чертеже»: one drawing sheet split into six frames by 1 px lines,
 * each with a title block (sheet number, stage), the drawing and its numbered legend.
 */
export function DrawingsSection({ copy }: { copy: LandingCopy }) {
  const c = copy.drawings
  return (
    <section className="sec" id="stages" aria-labelledby="stages-title">
      <div className="in">
        <div className="sec-head">
          <div className="eyebrow">{c.eyebrow}</div>
          <h2 id="stages-title">{c.title}</h2>
          <p>{c.lead}</p>
        </div>
        <ol className="dwg-sheet">
          {DRAWINGS.map(([key, Drawing], i) => {
            const item = c.items[key]
            return (
              <li key={key} className="dwg-cell">
                <div className="dwg-title">
                  <span className="dwg-no">
                    {c.sheet} {i + 1}/{DRAWINGS.length}
                  </span>
                  <span className="dwg-stage">
                    {c.stageLabel}: {item.stage}
                  </span>
                  <span className="dwg-typical">{c.typical}</span>
                </div>
                <h3>{item.title}</h3>
                <Drawing label={item.title} />
                <ol className="dwg-legend">
                  {item.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ol>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
