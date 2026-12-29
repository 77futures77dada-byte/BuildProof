import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRightIcon, CheckIcon, PlayIcon } from '../../components/icons'
import { changeLocale } from '../../i18n'
import { FOUNDER } from '../../config/founder'
import { isFilled, legalValue } from '../../config/legal'
import { PRICING, priceTable } from '../../config/pricing'
import { LEGAL_PATHS } from '../legal/paths'
import { hasStoredSession } from '../landing/session'
import { DEMO_OBJECTS, initialStageIndex, objectTotals, type DemoObjectKey } from '../landing/demoObjects'
import { examples, featured, invoice, currentMonth } from '../concept2/model'
import { Explorer } from './Explorer'
import { LazySiteLoop } from './LazySiteLoop'
import { Photo, Status } from './Report'
import type { Entry } from './reports'
import type { PageProps, Words } from './words'

const Drawings = lazy(() => import('../landing/drawings').then(m => ({ default: m.DrawingsSection })))

function Access({ t }: { t: Words }) {
  return <Link className="f3-action" to="/access" onClick={() => void changeLocale(t.lang, false)}>
    {t.cta}<ArrowRightIcon />
  </Link>
}

function Calculator({ t }: { t: Words }) {
  const { price: p } = t.copy
  const [month] = useState(() => currentMonth())
  const [count, setCount] = useState(1)
  const [days, setDays] = useState(21)
  const money = (value: number) => value.toLocaleString(t.lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'
  const monthLabel = new Date(Date.UTC(month.year, month.month - 1, 15)).toLocaleString(t.lang, { month: 'long', year: 'numeric' })
  const dailyBase = Math.min(PRICING.capEur, count * PRICING.perObjectEur)
  return <section id="price" className="f3-wrap f3-section">
    <div className="f3-label">{p.eyebrow}</div>
    <h2>{p.title}</h2>
    <div className="f3-price-grid">
      <div>
        <p>{p.lead}</p>
        <table>
          <thead><tr><th>{p.colObjects}</th><th>{p.colPrice}</th></tr></thead>
          <tbody>{priceTable().map(r => <tr key={r.objects}>
            <td>{r.capped ? '4–' + PRICING.capMaxObjects : p.row(r.objects)}</td><td>{r.eur} €</td>
          </tr>)}</tbody>
        </table>
        <p>{t.limits}</p>
        <ul>{p.included.map(item => <li key={item}><CheckIcon/>{item}</li>)}</ul>
      </div>
      <div className="f3-calc f3-paper">
        <h3>{t.calculator}</h3>
        <p>{monthLabel} · {t.formula}</p>
        <p>{t.calendarRule}</p>
        <label>{p.colObjects}<output>{count}</output>
          <input type="range" min={1} max={PRICING.capMaxObjects} value={count} onChange={e => setCount(+e.target.value)}/>
        </label>
        <label>{t.day}<output>{days} / {month.days}</output>
          <input type="range" min={0} max={month.days} value={days} onChange={e => setDays(+e.target.value)}/>
        </label>
        <div className="f3-sum" aria-live="polite">
          <span>{dailyBase} € × {days} ÷ {month.days}</span>
          <strong>{money(invoice(count, days, month.days))} {t.vat}</strong>
        </div>
        <p>{t.another} · {t.example} · {money(invoice(1, 21, month.days))} {t.vat}</p>
      </div>
    </div>
    <div className="f3-pricing-note"><p><strong>{p.day31Strong}</strong>{p.day31}</p><p>{p.invoice}</p></div>
    <Access t={t}/>
  </section>
}

function Classic({ t }: { t: Words }) {
  const d = t.copy.demo
  const [key, setKey] = useState<DemoObjectKey>('flat')
  const example = DEMO_OBJECTS[key]
  const [index, setIndex] = useState(() => initialStageIndex(example))
  const value = example.stages[index]
  const labels = d.stages[key] as Record<string, typeof d.stages.house.f>
  const item = labels[value.id]
  const sum = objectTotals(example.stages)
  return <details>
    <summary>{d.eyebrow} · {d.tabs.flat} / {d.tabs.house}</summary>
    <div className="f3-inset">
      <p>{d.demoNote}</p>
      <div className="f3-pills" role="group" aria-label={d.tabsLabel}>
        {(['flat', 'house'] as const).map(k => <button key={k} aria-pressed={key === k}
          onClick={() => { setKey(k); setIndex(initialStageIndex(DEMO_OBJECTS[k])) }}>{d.tabs[k]}</button>)}
      </div>
      <h3>{d.objectNames[key]}</h3>
      <p>{d.acceptedSmall} {sum.accepted}% · {d.withPending} {sum.withPending}%</p>
      <div className="f3-pills">{example.stages.map((s, i) => <button key={s.id} aria-pressed={index === i}
        onClick={() => setIndex(i)}>{labels[s.id].name} · {s.confirmed}%</button>)}</div>
      <div className="f3-paper" aria-live="polite">
        <h3>{item.name} · {value.confirmed}%</h3>
        <p>{value.confirmed !== value.claimed ? t.claimed + ' ' + value.claimed + '% · ' + t.status.pending : d.state[value.state]}</p>
        <p>{item.who} · {d.fields.taken} — {item.taken} · {d.fields.sent} — {item.sent}</p>
        <p>{item.note} {item.issue}</p>
      </div>
    </div>
  </details>
}

function Contact({ t }: { t: Words }) {
  const phone = legalValue('phone', t.lang)
  const email = legalValue('email', t.lang)
  return <div className="f3-contact">
    {isFilled(phone) && <a href={'tel:' + phone.replace(/\s/g, '')}>{phone}</a>}
    {isFilled(email) && <a href={'mailto:' + email}>{email}</a>}
  </div>
}

export function Landing({ t, url, demo, mode }: PageProps & { demo: typeof examples[number]; mode: string }) {
  const { copy: c } = t
  const [drawings, setDrawings] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const sample: Entry = demo.jobs.find(j => j.id === featured)!
  const { trust, comparison, footer } = c
  const external = () => void changeLocale(t.lang, false)
  const signedIn = hasStoredSession()
  return <>
    <main>
      <section className="f3-wrap f3-hero">
        <div className="f3-title">
          <h1>{t.headline}</h1>
          <p>{t.intro}</p>
        </div>
        <figure className="f3-proof">
          <a href="#building" onClick={() => setSelected(featured)}>
            <img src={sample.localURL ?? "/astra-v2/glass-demo.webp"} width="760" height="504" alt={sample.localURL ? t.yourPhoto : t.photo} fetchPriority="high"/>
            <div className="f3-line"><strong>{t.location(sample)}</strong><ArrowRightIcon /></div>
          </a>
          <figcaption>
            <div className="f3-stamp">{t.demoLabel} · {t.next}</div>
            <div className="f3-line"><span>{t.stageNow} <strong>{sample.accepted}%</strong></span>
              <span>{t.claimed} <strong>{sample.percent}%</strong></span></div>
            <Status t={t} status={sample.status}/>
          </figcaption>
        </figure>
        <div className="f3-offer">
          <p className="f3-rate">{t.pricing.split(/(€?29 ?€?|€?99 ?€?|30)/).map((bit,i) =>
            i%2 ? <strong key={i}>{bit}</strong> : bit)}</p>
          {FOUNDER && <a className="f3-contact-link" href="#contact">{t.receiver} · {FOUNDER.name}, Tallinn</a>}
          <div className="f3-hero-actions">
            <Access t={t}/>
            <Link to={url('owner')} className="f3-text"><PlayIcon size={22}/>{t.demo}</Link>
          </div>
          <p className="f3-after">{t.after}</p>
        </div>
      </section>
      <section id="how" className="f3-wrap f3-section">
        <h2>{c.how.eyebrow}</h2>
        <div className="f3-how">
          <div><LazySiteLoop locale={t.lang} loadingLabel={t.windows} mode={mode}/>
            <p className="f3-loop-caption">{t.another} · {t.windows}</p>
          </div>
          <ol className="f3-roles">
            {[t.link + ' ' + t.worker, t.threshold + ' ' + t.pending, t.sharing].map((line,i) =>
              <li key={i}><h3>{t.roles[i]}</h3><p>{line}</p></li>)}
          </ol>
        </div>
      </section>
      <section className="f3-wrap f3-section" id="building">
        <div className="f3-label">{t.next} · {c.hero.demoTag}</div>
        <h2>{t.builder}</h2>
        <p>{demo.address} · {t.description}</p><p>{t.notice} {t.progressCaption}</p>
        <Explorer block={demo} t={t} selected={selected} select={setSelected} />
      </section>
      <Calculator t={t}/>
      <section className="f3-wrap f3-section">
        <div className="f3-label">{c.firstDay.eyebrow}</div>
        <h2>{t.setup}</h2>
        <ol className="f3-start">{c.firstDay.steps.map((step, i) => <li key={i}><strong>{i+1}</strong>{step}</li>)}</ol>
        <h3>{comparison.title}</h3>
        <table><thead><tr><th>{comparison.beforeTitle}</th><th>{comparison.afterTitle}</th></tr></thead>
          <tbody>{comparison.rows.map(row => <tr key={row.after}><td>{row.before}</td><td>{row.after}</td></tr>)}</tbody>
        </table>
        <h3>{t.samples}</h3><p>{t.pipes}</p><p>{t.roof}</p>
        <Classic t={t}/>
        <details onToggle={e => setDrawings(e.currentTarget.open)}>
          <summary>{c.drawings.eyebrow}</summary>
          {drawings && <Suspense fallback={null}><Drawings copy={c}/></Suspense>}
        </details>
      </section>
      <section className="f3-wrap f3-section" id="trust">
        <div className="f3-label">{trust.eyebrow}</div>
        <h2>{trust.title}</h2><p>{trust.lead}</p>
        <div className="f3-trust">{[trust.kept, trust.not].map((items,i) => <div key={i}>
          <h3>{i ? trust.notTitle : trust.keptTitle}</h3>
          {items.map(item => <p key={item.strong}><strong>{item.strong}</strong> {item.text}</p>)}
        </div>)}</div>
        <h3>{trust.dataTitle}</h3><p>{trust.dataText}</p>
        {(['hosting','emailProvider','analytics','dpaTimeline'] as const).map((field, i) => {
          const value = legalValue(field, t.lang)
          return isFilled(value) ? <p key={field}>{[trust.hosting, trust.email, trust.analytics, trust.dpa][i]} · {value}</p> : null
        })}
        <Link className="f3-text" to={LEGAL_PATHS.dpa} onClick={external}>{trust.dpa}<ArrowRightIcon/></Link>
      </section>
      <section className="f3-wrap f3-section f3-faq" id="faq">
        <h2>{c.faq.title}</h2>
        {c.faq.items.map(q => <details key={q.q}><summary>{q.q}</summary>
          <p>{q.strong && <strong>{q.strong} </strong>}{q.a}</p>
          {q.contact && <Contact t={t}/>}
        </details>)}
      </section>
      <section className="f3-band" id="contact"><div className="f3-wrap f3-section f3-end">
        <div><h2>{t.accessNav}</h2><p>{t.request}</p><Access t={t}/></div>
        {FOUNDER && <div>
          <div className="f3-label">{c.founder.eyebrow}</div>
          <h3>{FOUNDER.name}</h3><p>{legalValue('companyName', t.lang)}</p>
          {FOUNDER.about.map(line => <p key={line}>{line}</p>)}
          <Contact t={t}/><p>{footer.reply}</p>
        </div>}
      </div></section>
    </main>
    <footer className="f3-wrap">
      <Link className="f3-text" to={url('palettes')}>{t.palettes}</Link>
      <p>{t.documents}</p>
      <nav aria-label={footer.docs}>
        {(['terms','privacy','dpa','contact'] as const).map(key =>
          <Link key={key} to={LEGAL_PATHS[key]} onClick={external}>{footer[key]}</Link>)}
        <Link to={signedIn ? '/dashboard' : '/login'} onClick={external}>{signedIn ? c.nav.toSites : c.nav.login}</Link>
      </nav>
    </footer>
  </>
}


export function Palettes({ t, url }: PageProps) {
  const sample = examples[0].jobs.find(j => j.id === featured)!
  return <main className="f3-wrap f3-section">
    <h1>{t.palettes}</h1>
    <nav className="f3-swatch-list" aria-label={t.palettes}>
      {['ink','brick','zinc'].map((key,i) => <a key={key} href={'#'+key} data-paint={key}>
        {t.paints[i]}<span className="f3-chips" aria-hidden="true">{['text','ink3','tint3','flag3','control'].map(name =>
          <span key={name} style={{background:'var(--' + name + ')'}}/>)}</span>
      </a>)}
    </nav>
    <div className="f3-variants">
      {['ink','brick','zinc'].map((key,i) => <section id={key} key={key} data-paint={key}>
        <h2>{t.paints[i]}</h2>
        <div className="f3-chips" aria-hidden="true">{['text','ink3','tint3','flag3','control'].map(name =>
          <span key={name} style={{background:'var(--' + name + ')'}}/>)}</div>
        <div className="f3-stamp">{t.demoLabel} · {t.next}</div>
        <h3>{t.location(sample)}</h3>
        <Photo job={sample} t={t}/>
        <Status t={t} status="pending"/>
        <p>{t.pending}</p>
        <Link className="f3-action" to={url().split('&paint=')[0]+'&paint='+key}>{t.samplePage}<ArrowRightIcon/></Link>
      </section>)}
    </div>
  </main>
}
