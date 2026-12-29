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
import { examples, featured, invoice, currentMonth } from './model'
import { Explorer } from './Explorer'
import type { PageProps, Words } from './words'

const Drawings = lazy(() => import('../landing/drawings').then(m => ({ default: m.DrawingsSection })))

function Access({ t }: { t: Words }) {
  return <Link className="b-action" to="/access" onClick={() => void changeLocale(t.lang, false)}>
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
  return <section id="price" className="b-wrap b-section">
    <div className="b-label">{p.eyebrow}</div>
    <h2>{p.title}</h2>
    <div className="b-price-grid">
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
      <div className="b-calc b-paper">
        <h3>{t.calculator}</h3>
        <p>{monthLabel} · {t.formula}</p>
        <label>{p.colObjects}<output>{count}</output>
          <input type="range" min={1} max={PRICING.capMaxObjects} value={count} onChange={e => setCount(+e.target.value)}/>
        </label>
        <label>{t.day}<output>{days} / {month.days}</output>
          <input type="range" min={0} max={month.days} value={days} onChange={e => setDays(+e.target.value)}/>
        </label>
        <div className="b-sum" aria-live="polite">
          <span>{dailyBase} € × {days} ÷ {month.days}</span>
          <strong>{money(invoice(count, days, month.days))} {t.vat}</strong>
        </div>
        <p>{t.example} · {money(invoice(1, 21, month.days))} {t.vat}</p>
      </div>
    </div>
    <div className="b-pricing-note"><p><strong>{p.day31Strong}</strong>{p.day31}</p><p>{p.invoice}</p></div>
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
    <div className="b-inset">
      <p>{d.demoNote}</p>
      <div className="b-pills" role="group" aria-label={d.tabsLabel}>
        {(['flat', 'house'] as const).map(k => <button key={k} aria-pressed={key === k}
          onClick={() => { setKey(k); setIndex(initialStageIndex(DEMO_OBJECTS[k])) }}>{d.tabs[k]}</button>)}
      </div>
      <h3>{d.objectNames[key]}</h3>
      <p>{d.acceptedSmall} {sum.accepted}% · {d.withPending} {sum.withPending}%</p>
      <div className="b-pills">{example.stages.map((s, i) => <button key={s.id} aria-pressed={index === i}
        onClick={() => setIndex(i)}>{labels[s.id].name} · {s.confirmed}%</button>)}</div>
      <div className="b-paper" aria-live="polite">
        <h3>{item.name} · {value.confirmed}%</h3>
        <p>{value.confirmed !== value.claimed ? t.copy.how.pendingJump(item.name, value.confirmed, value.claimed) : d.state[value.state]}</p>
        <p>{item.who} · {d.fields.taken} — {item.taken} · {d.fields.sent} — {item.sent}</p>
        <p>{item.note} {item.issue}</p>
      </div>
    </div>
  </details>
}

function Contact({ t }: { t: Words }) {
  const phone = legalValue('phone', t.lang)
  const email = legalValue('email', t.lang)
  return <div className="b-contact">
    {isFilled(phone) && <a href={'tel:' + phone.replace(/\s/g, '')}>{phone}</a>}
    {isFilled(email) && <a href={'mailto:' + email}>{email}</a>}
  </div>
}

export function Landing({ t, url }: PageProps) {
  const { copy: c } = t
  const [drawings, setDrawings] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const demo = examples[0]
  const sample = demo.jobs.find(j => j.id === featured)!
  const { trust, comparison, footer } = c
  const external = () => void changeLocale(t.lang, false)
  const signedIn = hasStoredSession()
  return <>
    <main>
      <section className="b-wrap b-hero">
        <div className="b-lead">
          <div className="b-label">{t.eyebrow}</div>
          <h1>{t.headline}<br/>{t.second}<i aria-hidden="true">.</i></h1>
          <p>{t.intro}</p>
          <div className="b-bill">{t.billing} <strong>29 €</strong> {t.per}, <strong>{t.cap}</strong>. {t.free}</div>
          <div className="b-hero-actions">
            <Access t={t}/>
            <Link to={url('owner')} className="b-text"><PlayIcon size={22}/>{t.demo}</Link>
          </div>
          <p className="b-after">{t.billingNote}</p>
        </div>
        <div className="b-visual">
          <div className="b-poster">
            <img src="/astra-v2/hero.webp" srcSet="/astra-v2/hero-sm.webp 768w, /astra-v2/hero.webp 1536w"
              sizes="(max-width: 800px) 96vw, 54vw" fetchPriority="high" width="1536" height="1536" alt={t.poster}/>
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <path d="M25.13 46.33 11 60.46V87" fill="none" stroke="var(--milk)" strokeWidth=".8"/>
              <path d="M25.13 46.33 11 60.46V87" fill="none" stroke="var(--dark-ink)" strokeWidth=".35"/>
              <circle cx="25.13" cy="46.33" r="3" fill="var(--hot)" opacity=".4"/>
              <circle cx="25.13" cy="46.33" r="1.55" fill="var(--hot)" stroke="var(--milk)" strokeWidth=".6"/>
            </svg>
            <a href="#building" className="b-callout" onClick={() => setSelected(featured)}>
              <img src="/astra-v2/window-demo.webp" width="85" height="76" alt={t.photo}/>
              <div><span>A · {t.floor(sample.floor)}</span>
                <strong>{t.trade.windows} · {sample.percent}%</strong>
                <span className="b-state pending">{t.status.pending}</span>
              </div>
            </a>
          </div>
          <div className="b-caption">{t.next} · {demo.address} · {c.hero.demoTag}</div>
        </div>
      </section>
      <div className="b-band" id="how">
        <section className="b-wrap b-section">
          <div className="b-label">{c.how.eyebrow}</div>
          <h2>{t.howTitle}</h2>
          <p>{t.howIntro}</p>
          <div className="b-steps">{t.steps.map((s, i) => <article key={i}>
            <div className="b-step-head"><span>0{i+1}</span>{t.roles[i]}</div>
            <h3>{s.title}</h3><p>{s.text}</p>
            <div className="b-sample">{[t.trade.windows + ' · 75%', '40% → 75% · ' + t.status.pending, t.stateLine][i]}</div>
          </article>)}</div>
        </section>
      </div>
      <section className="b-wrap b-section" id="building">
        <div className="b-label">{t.next} · {c.hero.demoTag}</div>
        <h2>{t.builder}</h2>
        <p>{t.description} {c.demo.demoNote}</p>
        <Explorer block={demo} t={t} selected={selected} select={setSelected} />
      </section>
      <Calculator t={t}/>
      <section className="b-wrap b-section">
        <div className="b-label">{c.firstDay.eyebrow}</div>
        <h2>{t.setup}</h2>
        <ol className="b-start">{c.firstDay.steps.map((step, i) => <li key={i}><strong>{i+1}</strong>{step}</li>)}</ol>
        <h3>{comparison.title}</h3>
        <table><thead><tr><th>{comparison.beforeTitle}</th><th>{comparison.afterTitle}</th></tr></thead>
          <tbody>{comparison.rows.map(row => <tr key={row.after}><td>{row.before}</td><td>{row.after}</td></tr>)}</tbody>
        </table>
        <Classic t={t}/>
        <details onToggle={e => setDrawings(e.currentTarget.open)}>
          <summary>{c.drawings.eyebrow}</summary>
          {drawings && <Suspense fallback={null}><Drawings copy={c}/></Suspense>}
        </details>
      </section>
      <section className="b-wrap b-section" id="trust">
        <div className="b-label">{trust.eyebrow}</div>
        <h2>{trust.title}</h2><p>{trust.lead}</p>
        <div className="b-trust">{[trust.kept, trust.not].map((items,i) => <div key={i}>
          <h3>{i ? trust.notTitle : trust.keptTitle}</h3>
          {items.map(item => <p key={item.strong}><strong>{item.strong}</strong> {item.text}</p>)}
        </div>)}</div>
        <h3>{trust.dataTitle}</h3><p>{trust.dataText}</p>
        {(['hosting','emailProvider','analytics','dpaTimeline'] as const).map((field, i) => {
          const value = legalValue(field, t.lang)
          return isFilled(value) ? <p key={field}>{[trust.hosting, trust.email, trust.analytics, trust.dpa][i]} · {value}</p> : null
        })}
        <Link className="b-text" to={LEGAL_PATHS.dpa} onClick={external}>{trust.dpa}<ArrowRightIcon/></Link>
      </section>
      <section className="b-wrap b-section b-faq" id="faq">
        <h2>{c.faq.title}</h2>
        {c.faq.items.map(q => <details key={q.q}><summary>{q.q}</summary>
          <p>{q.strong && <strong>{q.strong} </strong>}{q.a}</p>
          {q.contact && <Contact t={t}/>}
        </details>)}
      </section>
      <section className="b-band" id="contact"><div className="b-wrap b-section b-end">
        <div><h2>{c.final.title}</h2><p>{c.final.lead}</p><Access t={t}/></div>
        {FOUNDER && <div>
          <div className="b-label">{c.founder.eyebrow}</div>
          <h3>{FOUNDER.name}</h3>
          {FOUNDER.about.map(line => <p key={line}>{line}</p>)}
          <Contact t={t}/><p>{footer.reply}</p>
        </div>}
      </div></section>
    </main>
    <footer className="b-wrap">
      <p>{legalValue('companyName', t.lang)}</p>
      <nav aria-label={footer.docs}>
        {(['terms','privacy','dpa','contact'] as const).map(key =>
          <Link key={key} to={LEGAL_PATHS[key]} onClick={external}>{footer[key]}</Link>)}
        <Link to={signedIn ? '/dashboard' : '/login'} onClick={external}>{signedIn ? c.nav.toSites : c.nav.login}</Link>
      </nav>
    </footer>
  </>
}
