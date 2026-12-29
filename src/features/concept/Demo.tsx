import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRightIcon, CameraIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, Icon } from '../../components/icons'
import type { Preview } from './Concept'
import type { Copy } from './copy'
import basePhoto from '../../../supabase/seed/photos/1.jpg'
import wallPhoto from '../../../supabase/seed/photos/3.jpg'
import reportPhoto from '../../../supabase/seed/photos/2.jpg'

const parts = ['foundation', 'frame', 'roof', 'windows', 'electric', 'plumbing', 'finish']
const sites = ['Männi 12, Viimsi', 'Pargi 6, Tartu', 'Kalda 8, Pärnu']
const weights = [20, 25, 15, 10, 10, 10, 10]
function total(values: number[]) {
  const basis = weights.slice(0, values.length)
  return Math.round(values.reduce((sum, v, i) => sum + v * basis[i], 0) / basis.reduce((a, b) => a + b))
}

function Part({ index }: { index: number }) {
  const url = '/astra/' + parts[index]
  return <img className="a-part" src={url + '.webp'} srcSet={url + '@2x.webp 2x'} width="64" height="64" alt="" />
}

function Meter({ value }: { value: number }) {
  return <div className="a-meter" aria-hidden="true"><div style={{ width: value + '%' }} /></div>
}

function Sheet({ t, title, close, children }: { t: Copy; title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog aria-labelledby="a-title" className="a-sheet" ref={ref} onCancel={close}>
    <div className="a-line"><h2 id="a-title">{title}</h2><button aria-label={t.close} onClick={close}><CloseIcon /></button></div>
    {children}
  </dialog>
}

type Demo = Preview & { confirmed: number }
type OwnerProps = Demo & { pending: number | null; approve: () => void; overview: boolean }

export function Owner({ t, href, confirmed, pending, approve, overview }: OwnerProps) {
  const [params] = useSearchParams()
  const [review, setReview] = useState(false)
  const site = overview ? [1, 2].find(i => String(i) === params.get('site')) ?? 0 : 0
  const states = [[100, confirmed, 0, 0, 0, 0, 0], [100, 100, 100, 100, 65, 50, 0], [100, 100, 80, 20, 0, 0, 0]]
  const values = states[site]
  const queue = site !== 0 ? null : pending ? <div className="a-queue">
    <img width="112" height="84" src={reportPhoto} alt={t.photo} />
    <div><span className="a-alert">{t.queue}</span><h3>{sites[0]}</h3><p className="a-stamp">18.06.2026 · 14:30</p></div>
    <div><p>{t.stages[1]}</p><strong className="a-link">{confirmed}% <ArrowRightIcon /> {pending}%</strong></div>
    <button className="a-btn" onClick={() => setReview(true)}>{t.review}<ArrowRightIcon /></button>
  </div> : <div className="a-ok" role="status"><CheckIcon />{t.empty}</div>

  return <div className="a-work">
    {overview
      ? <Link className="a-link" to={href('owner')}><ChevronLeftIcon />{t.sites}</Link>
      : <div className="a-kicker"><i />Tamm Ehitus OÜ · {t.sample}</div>}
    <div className="a-line a-heading">
      <h1>{overview ? sites[site] : t.sites}</h1>
      {site === 0 && <Link className="a-link" to={href('c')} aria-label={t.client + ' · ' + sites[0]}>{t.client}<ArrowRightIcon /></Link>}
    </div>
    {queue}
    {overview ? <div className="a-columns">
      <section className="a-panel a-model">
        <p>{t.progress}</p><div className="a-value">{total(values)}%</div>
        <Meter value={total(values)} />
        <img src="/astra/house-sm.webp" srcSet="/astra/house.webp 2x" width="720" height="480" alt="" />
        <p>{t.house}</p>
      </section>
      <section className="a-panel">
        <h2>{t.details}</h2>
        {values.map((v, i) => <div key={parts[i]} className="a-stage">
          <Part index={i} /><span>{t.stages[i]}</span><Meter value={v} /><strong>{v}%</strong>
        </div>)}
      </section>
    </div> : <section className="a-list">
      <h2>{t.all} <span>({sites.length})</span></h2>
      {sites.map((name, i) => {
        const part = states[i].findIndex(x => x < 100)
        const ready = total(states[i])
        return <Link key={name} to={href('overview') + '&site=' + i}>
          <Part index={part} />
          <div><h3>{name}</h3><p>{t.stages[part]}</p></div>
          <Meter value={ready} /><strong>{ready}%</strong><ChevronRightIcon />
        </Link>
      })}
    </section>}
    {review && pending && <Sheet t={t} title={t.report} close={() => setReview(false)}>
      <p>{sites[0]} · Mart Kask<br />18.06.2026 · 14:30</p>
      <img className="a-photo" src={reportPhoto} alt={t.photo} />
      <h3>{t.stages[1]} · {confirmed}% → {pending}%</h3>
      <p>{t.public}</p>
      <div className="a-actions">
        <button className="a-btn" onClick={() => { approve(); setReview(false) }}><CheckIcon />{t.accept}</button>
        <button onClick={() => setReview(false)}>{t.return}</button>
      </div>
    </Sheet>}
  </div>
}

// The sample report uses a jump above the review threshold. No file or link token enters the demo.
export function Worker({ t, href, send, confirmed }: Demo & { send: (claim: number) => void }) {
  const [photo, setPhoto] = useState(false)
  const [claim, setClaim] = useState(90)
  const [sent, setSent] = useState(false)
  return <section className="a-work a-field">
    <div className="a-kicker"><i />{t.demoSite}</div>
    <h1>{sites[0]}</h1>
    <div className="a-panel">
      {sent || confirmed > 50 ? <>
        <h2 role="status">{sent ? t.sent : t.empty}</h2>
        <Link className="a-btn" to={href(sent ? 'owner' : 'c')}>{sent ? t.owner : t.client}<ArrowRightIcon /></Link>
      </> : <>
        <div className="a-line"><h2>{t.stages[1]}</h2><span>{t.now} {confirmed}%</span></div>
        <fieldset>
          <legend>{t.percent}</legend>
          <div>{[80, 90, 100].map(n => <button key={n} aria-pressed={claim === n} onClick={() => setClaim(n)}>{n}%</button>)}</div>
        </fieldset>
        <button className="a-add" onClick={() => setPhoto(!photo)}>
          {photo ? <><img src={reportPhoto} alt={t.photo} width="100" height="72" />{t.remove}<CloseIcon /></>
            : <><CameraIcon size={34} /><span>{t.add}<small>{t.example}</small></span></>}
        </button>
        <button className="a-btn" disabled={!photo} onClick={() => { send(claim); setSent(true) }}>{t.send}<ArrowRightIcon /></button>
      </>}
      <p>{t.local}</p>
    </div>
  </section>
}

export function Client({ t, confirmed }: Demo) {
  const [zoom, setZoom] = useState<number | null>(null)
  const reports = [
    { stage: 1, value: confirmed, photo: confirmed === 50 ? wallPhoto : reportPhoto, date: confirmed === 50 ? '16.06.2026' : '18.06.2026' },
    { stage: 0, value: 100, photo: basePhoto, date: '04.06.2026' },
  ]
  const visible = total([100, confirmed])
  return <div className="a-work a-client">
    <div className="a-kicker"><i />Tamm Ehitus OÜ · {t.demoSite}</div>
    <div className="a-line a-heading"><h1>{sites[0]}</h1><span className="a-ok"><CheckIcon />{t.approved}</span></div>
    <div className="a-columns">
      <section className="a-panel">
        <h2>{t.shows}</h2>
        <div className="a-value">{visible}%</div>
        <Meter value={visible} />
        {reports.map(r => <div key={r.stage} className="a-stage">
          <Part index={r.stage} /><span>{t.stages[r.stage]}</span><strong>{r.value}%</strong>
        </div>)}
        <p>{t.note}</p>
      </section>
      <section className="a-gallery">
        <h2>{t.photo}</h2>
        {reports.map((r, i) => <button key={r.stage} onClick={() => setZoom(i)}>
          <img className="a-photo" src={r.photo} alt={t.stages[r.stage]} width="600" height="325" />
          <span className="a-line"><strong>{t.stages[r.stage]} · {r.value}%</strong>{r.date}
            <Icon><path d="M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6" /></Icon>
          </span>
        </button>)}
      </section>
    </div>
    {zoom !== null && <Sheet t={t} title={t.stages[reports[zoom].stage]} close={() => setZoom(null)}>
      <img src={reports[zoom].photo} alt={t.photo} />
      <p>{t.date} · {reports[zoom].date}</p>
    </Sheet>}
  </div>
}
