import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRightIcon, CameraIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon } from '../../components/icons'
import { REVIEW_THRESHOLD } from '../landing/demoObjects'
import { examples, featured, isShared, summary, visibleToClient, type Block, type Job } from './model'
import type { PageProps, Words } from './words'
import { Explorer } from './Explorer'
import { Photo, Status } from './Report'

type ProductProps = PageProps & { primary: Block; save: (j: Job) => void }

function Modal({ t, name, close, children }: { t: Words; name: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return <dialog ref={ref} aria-label={name} onCancel={close}>
    <div className="b-row"><h2>{name}</h2><button aria-label={t.close} onClick={close}><CloseIcon/></button></div>
    {children}
  </dialog>
}

export function Owner({ t, primary, save, url, site }: ProductProps & { site: number }) {
  const [selected, select] = useState<string | null>(null)
  const [review, setReview] = useState<Job | null>(null)
  const [showAll, expand] = useState(false)
  const blocks = [primary, ...examples.slice(1)]
  const block = blocks[site]
  const queue = primary.jobs.filter(j => j.status === 'pending').sort((a,b) => b.date.localeCompare(a.date))
  const attention = <section className="b-attention">
    <h2>{t.attention} <span>({queue.length})</span></h2>
    {!queue.length && <p role="status">{t.empty}</p>}
    {queue.slice(0, showAll ? queue.length : 1).map(j => <article key={j.id} className="b-paper b-request">
      <Photo t={t} job={j}/>
      <div><h3>{primary.address}</h3><strong>{t.location(j)}</strong><p>{j.person} · {j.date}</p></div>
      <div><Status t={t} status={j.status}/><div className="b-claim">{j.accepted}% → {j.percent}%</div></div>
      <button className="b-action" onClick={() => setReview(j)}>{t.check}<ArrowRightIcon/></button>
    </article>)}
    {queue.length > 1 && <button className="b-text" aria-expanded={showAll} onClick={() => expand(!showAll)}>
      {showAll ? t.close : t.queue + ' (' + queue.length + ')'}<ChevronRightIcon/>
    </button>}
  </section>
  return <>
    {block && <Link className="b-text" to={url('owner')} onClick={() => select(null)}><ChevronLeftIcon/>{t.sites}</Link>}
    <div className="b-row b-heading"><h1>{block ? block.address : t.sites}</h1>
      {(!block || site === 0) && <Link className="b-text" to={url('c')}>{t.client}<ArrowRightIcon/></Link>}
    </div>
    {!block ? <>
      {attention}
      <section className="b-sites"><h2>{t.active}</h2>
        {blocks.map((b,i) => <Link key={i} to={url('owner', i)} onClick={() => select(null)}>
          <div className="b-site-no">0{i+1}</div>
          <div><h3>{b.address}</h3><p>{b.sections.join(' / ')} · {t.floor(1)} – {t.floor(b.floors)}</p></div>
          <div className="b-bar"><i style={{width: summary(b.jobs) + '%'}}/></div>
          <strong>{summary(b.jobs)}%</strong><ChevronRightIcon/>
        </Link>)}
      </section>
    </> : <>
      <div className="b-metrics">
        <div>{t.stageNow}<strong>{summary(block.jobs)}%</strong></div>
        <div>{t.claimed}<strong>{summary(block.jobs, true)}%</strong></div>
        <div>{t.status.pending}<strong>{block.jobs.filter(j => j.status === 'pending').length}</strong></div>
      </div>
      <p>{t.description}</p>
      <Explorer key={site} t={t} block={block} selected={selected} select={select}/>
      {site === 0 && attention}
    </>}
    {review && <Modal t={t} name={t.check} close={() => setReview(null)}>
      <h3>{t.location(review)}</h3><p>{primary.address} · {review.person} · {review.date}</p>
      <Photo job={review} t={t}/>
      <div className="b-claim">{review.accepted}% → {review.percent}%</div>
      <p>{isShared(review) ? t.stateLine : t.private}</p>
      <div className="b-controls"><button className="b-action" onClick={() => {
        save({ ...review, accepted: review.percent, status: 'confirmed' }); setReview(null)
      }}><CheckIcon/>{t.accept}</button><button onClick={() => setReview(null)}>{t.defer}</button></div>
    </Modal>}
  </>
}

export function Client({ t, primary }: PageProps & { primary: Block }) {
  const [section, setSection] = useState('A')
  const [floor, setFloor] = useState(0)
  const [zoom, setZoom] = useState<Job | null>(null)
  const shared = visibleToClient(primary).filter(j => j.section === section)
  const levels = [...new Set(shared.map(j => j.floor))].sort((a,b) => b-a)
  const reports = shared.filter(j => !floor || j.floor === floor)
  return <>
    <div className="b-row b-heading"><h1>{primary.address}</h1><span>Tamm Ehitus OÜ</span></div>
    <div className="b-client-view">
      <div>
        <h2>{t.clientTitle}</h2><p>{t.visibility}</p>
        <div className="b-pills">{primary.sections.map(s => <button key={s} onClick={() => {setSection(s); setFloor(0)}} aria-pressed={section === s}>{t.section(s)}</button>)}</div>
        <div className="b-pills">{[0, ...levels].map(n => <button key={n} onClick={() => setFloor(n)} aria-pressed={floor === n}>{n ? t.floor(n) : t.all}</button>)}</div>
      </div>
      <div className="b-feed">
        {reports.map(j => <button className="b-paper" key={j.id} onClick={() => setZoom(j)}>
          <Photo job={j} t={t}/>
          <span className="b-row"><strong>{t.location(j)}</strong><strong>{j.accepted}%</strong></span>
          <span className="b-row"><Status status="confirmed" t={t}/>{j.date.split(' · ')[0]}</span>
        </button>)}
      </div>
    </div>
    {zoom && <Modal t={t} name={t.location(zoom)} close={() => setZoom(null)}>
      <Photo job={zoom} t={t}/><p>{zoom.date} · {zoom.accepted}% · {t.photo}</p>
    </Modal>}
  </>
}

export function Worker({ t, primary, url, save }: ProductProps) {
  const available = primary.jobs.filter(j => j.accepted < 100)
  const first = available.find(j => j.id === featured) ?? available[0]
  const suggested = (j: Job) => j.percent > j.accepted ? j.percent : Math.min(100, (Math.floor(j.accepted/25)+1)*25)
  const [id, setId] = useState(first?.id)
  const [picture, add] = useState(false)
  const [value, setValue] = useState(first ? suggested(first) : 100)
  const [sent, setSent] = useState<Job | null>(null)
  const job = available.find(j => j.id === id) ?? first
  if (!job && !sent) return <h1>{primary.address} · 100%</h1>
  if (!job && sent) return <h1 role="status">{t.sent} · 100%</h1>
  const options = [...new Set([25, 50, 75, 100, job.percent].filter(n => n > job.accepted))].sort((a,b) => a-b)
  return <section className="b-worker">
    <h1>{primary.address}</h1>
    <div className="b-paper">
      {sent ? <>
        <h2 role="status">{t.sent}</h2>
        <p>{t.location(sent)} · {sent.percent}%</p>
        <Status t={t} status={sent.status}/>
        <Link className="b-action" to={url('owner')}>{t.owner}<ArrowRightIcon/></Link>
      </> : <>
        <label>{t.pick}
          <select value={job.id} onChange={e => {
            const j = available.find(k => k.id === e.target.value)!
            setId(j.id); add(false)
            setValue(suggested(j))
          }}>
            {primary.sections.map(s => <optgroup key={s} label={t.section(s)}>
              {available.filter(j => j.section === s).map(j => <option value={j.id} key={j.id}>{s} · {t.floor(j.floor)} · {t.trade[j.trade]}</option>)}
            </optgroup>)}
          </select>
        </label>
        <button className="b-add" onClick={() => add(!picture)}>
          {picture ? <><Photo job={{...job, percent:value}} t={t}/>{t.remove}<CloseIcon/></> : <><CameraIcon size={34}/>{t.add}</>}
        </button>
        <fieldset><legend>{t.progress} · {t.stageNow} {job.accepted}%</legend>
          <div className="b-pills">{options.map(n => <button key={n} aria-pressed={value === n} onClick={() => setValue(n)}>{n}%</button>)}</div>
        </fieldset>
        <button className="b-action" disabled={!picture} onClick={() => {
          const pending = value - job.accepted > REVIEW_THRESHOLD
          const report: Job = { ...job, person: 'Mart Sepp', date: '18.06.2026 · 15:10', percent: value,
            accepted: pending ? job.accepted : value, status: pending ? 'pending' : 'work' }
          save(report); setSent(report)
        }}>{t.send}<ArrowRightIcon/></button>
      </>}
      <p>{t.local}</p>
    </div>
  </section>
}
