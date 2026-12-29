import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRightIcon, CameraIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon } from '../../components/icons'
import { reportFrom, confirm, type Entry } from './reports'
import { examples, featured, isShared, summary, visibleToClient, type Block, type Job } from '../concept2/model'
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
    <div className="f3-row"><h2>{name}</h2><button aria-label={t.close} onClick={close}><CloseIcon/></button></div>
    {children}
  </dialog>
}

export function Owner({ t, primary, save, url, site }: ProductProps & { site: number }) {
  const [selected, select] = useState<string | null>(null)
  const [review, setReview] = useState<Entry | null>(null)
  const [confirmed, setConfirmed] = useState<Job | null>(null)
  const [showAll, expand] = useState(false)
  const blocks = [primary, ...examples.slice(1)]
  const block = blocks[site]
  const queue = primary.jobs.filter(j => j.status === 'pending').sort((a,b) => b.date.localeCompare(a.date))
  const internal = primary.jobs.filter((j: Entry) => j.submitted && j.status === 'work' && isShared(j))
  const attention = <section className="f3-attention">
    <h2>{t.attention} <span>({queue.length})</span></h2>
    {confirmed && <p className="f3-success" role="status">{t.ready} {t.location(confirmed)} · {confirmed.percent}% · {isShared(confirmed) ? t.opened : t.private}</p>}
    {!queue.length && <p role="status">{t.empty}</p>}
    {queue.slice(0, showAll ? queue.length : 1).map(j => <article key={j.id} className="f3-paper f3-request">
      <Photo t={t} job={j}/>
      <div><h3>{primary.address}</h3><strong>{t.location(j)}</strong><p>{j.person} · {j.date}</p></div>
      <div><Status t={t} status={j.status}/><div className="f3-values">
        <span>{t.stageNow} <strong>{j.accepted}%</strong></span>
        <span>{t.claimed} <strong>{j.percent}%</strong></span>
      </div></div>
      <button className="f3-action" onClick={() => setReview(j)}>{t.check}<ArrowRightIcon/></button>
    </article>)}
    {queue.length > 1 && <button className="f3-text" aria-expanded={showAll} onClick={() => expand(!showAll)}>
      {showAll ? t.close : t.more + ' (' + (queue.length - 1) + ')'}<ChevronRightIcon/>
    </button>}
    {internal.map(j => <div key={j.id} className="f3-line">
      <span>{t.accepted} · {t.location(j)} · {j.percent}%</span>
      <button className="f3-text" onClick={() => setReview(j)}>{t.publish}<ArrowRightIcon/></button>
    </div>)}
    <p>{t.demoScope}</p>
  </section>
  return <>
    {block && <Link className="f3-text" to={url('owner')} onClick={() => select(null)}><ChevronLeftIcon/>{t.sites}</Link>}
    <div className="f3-row f3-heading"><h1>{block ? block.address : t.sites}</h1>
      {(!block || site === 0) && <Link className="f3-text" to={url('c') + (confirmed && isShared(confirmed) ? '&section='+confirmed.section+'&floor='+confirmed.floor : '')}>{t.clientView} · {primary.address}<ArrowRightIcon/></Link>}
    </div>
    {!block ? <>
      {attention}
      <section className="f3-sites"><h2>{t.active}</h2>
        {blocks.map((b,i) => <Link key={i} to={url('owner', i)} onClick={() => select(null)}>
          <div><h3>{b.address}</h3><p>{b.sections.join(' / ')} · {t.floor(1)} – {t.floor(b.floors)}</p></div>
          <div className="f3-bar"><i style={{width: summary(b.jobs) + '%'}}/></div>
          <strong>{summary(b.jobs)}%</strong><ChevronRightIcon/>
        </Link>)}
      </section>
    </> : <>
      <div className="f3-metrics">
        <div>{t.stageNow}<strong>{summary(block.jobs)}%</strong></div>
        <div>{t.claimed}<strong>{summary(block.jobs, true)}%</strong></div>
        <div>{t.status.pending}<strong>{block.jobs.filter(j => j.status === 'pending').length}</strong></div>
      </div>
      <p>{t.description} {t.progressCaption}</p>
      <Explorer key={site} t={t} block={block} selected={selected} select={select}/>
      {site === 0 && attention}
    </>}
    {review && <Modal t={t} name={t.check} close={() => setReview(null)}>
      <h3>{t.location(review)}</h3><p>{primary.address} · {review.person} · {review.date}</p>
      <Photo job={review} t={t}/>
      <div className="f3-values">
        <span>{t.stageNow} <strong>{review.accepted}%</strong></span>
        <span>{t.claimed} <strong>{review.percent}%</strong></span>
      </div>
      {review.prior && <details><summary>{t.previous} · {review.prior.percent}%</summary>
        <p>{review.prior.person} · {review.prior.date}</p><Photo job={review.prior} t={t}/>
      </details>}
      {review.id === 'B-3-balconies' && review.percent === 75 && review.accepted === 40 && <p>{t.balconyNote}</p>}
      <p>{isShared(review) ? t.stateLine : t.private}</p>
      <div className="f3-controls"><button className="f3-action" onClick={() => {
        save(confirm(review)); setConfirmed(review); setReview(null)
      }}><CheckIcon/>{t.accept}</button><button onClick={() => setReview(null)}>{t.close}</button></div>
    </Modal>}
  </>
}

export function Client({ t, primary }: PageProps & { primary: Block }) {
  const [query] = useSearchParams()
  const [section, setSection] = useState(query.get('section') === 'B' ? 'B' : 'A')
  const [zoom, setZoom] = useState<Job | null>(null)
  const shared = visibleToClient(primary).filter(j => j.section === section)
  const levels = [...new Set(shared.map(j => j.floor))].sort((a,b) => b-a)
  const [floor, setFloor] = useState(levels.includes(Number(query.get('floor'))) ? Number(query.get('floor')) : levels[0])
  const reports = shared.filter(j => !floor || j.floor === floor)
  return <>
    <div className="f3-row f3-heading"><h1>{primary.address}</h1><span>{t.notice}</span></div>
    <div className="f3-client-view">
      <div>
        <h2>{t.clientTitle}</h2><p>{t.client}</p><p>{t.act}</p>
        <div className="f3-pills" role="group" aria-label={t.sections}>{primary.sections.map(s => <button key={s} onClick={() => {
          setSection(s)
          setFloor(Math.max(...visibleToClient(primary).filter(j => j.section === s).map(j=>j.floor)))
        }} aria-pressed={section === s}>{t.section(s)}</button>)}</div>
        <div className="f3-pills" role="group" aria-label={t.floorList}>{[0, ...levels].map(n => <button key={n} onClick={() => setFloor(n)} aria-label={n ? t.floor(n) : t.all} aria-pressed={floor === n}>{n || t.all}</button>)}</div>
        {!floor && <p>{t.photoNote}</p>}
      </div>
      <div className="f3-feed" aria-live="polite">
        {floor > 0 && <div className="f3-floor-summary"><h3>{t.section(section)} · {t.floor(floor)}</h3>
          {reports.map(j => <div key={j.id} className="f3-line">{t.trade[j.trade]} <strong>{j.accepted}%</strong></div>)}
          <p>{t.noMore}</p></div>}
        {reports.map(j => <button className="f3-paper" key={j.id} onClick={() => setZoom(j)}>
          <Photo job={j} t={t}/>
          <span className="f3-row"><strong>{t.location(j)}</strong><strong>{j.accepted}%</strong></span>
          <span className="f3-row"><Status status="confirmed" t={t}/>{j.date.split(' · ')[0]}</span>
        </button>)}
      </div>
    </div>
    {zoom && <Modal t={t} name={t.location(zoom)} close={() => setZoom(null)}>
      <Photo job={zoom} t={t}/><p>{zoom.date} · {zoom.accepted}% · {('localURL' in zoom && zoom.localURL) ? t.yourPhoto : t.photoNote}</p>
    </Modal>}
  </>
}

export function Worker({ t, primary, url, save }: ProductProps) {
  const available = primary.jobs.filter(j => j.accepted < 100)
  const first = available.find(j => j.id === featured) ?? available[0]
  const suggested = (j: Job) => j.percent > j.accepted ? j.percent : Math.min(100, (Math.floor(j.accepted/25)+1)*25)
  const [id, setId] = useState(first?.id)
  const [picture, add] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const reading = useRef(0)
  async function attach(photo?: File) {
    if (!photo) return
    const seq = ++reading.current
    add(null)
    setError(false)
    try {
      if (!photo.type.startsWith('image/')) throw Error()
      const data = await new Promise<string>((resolve,reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = reject
        reader.readAsDataURL(photo)
      })
      const img = new Image()
      img.src = data
      await img.decode()
      if (reading.current === seq) add(data)
    } catch { if (reading.current === seq) setError(true) }
  }
  const [value, setValue] = useState(first ? suggested(first) : 100)
  const [sent, setSent] = useState<Job | null>(null)
  const job = available.find(j => j.id === id) ?? first
  if (!job && !sent) return <h1>{primary.address} · 100%</h1>
  if (!job && sent) return <><h1 role="status">{t.sent} · {sent.percent}%</h1><Link className="f3-action" to={url('owner')}>{t.owner}</Link></>
  const choose = (j: Job) => {
    setId(j.id); add(null); reading.current++; setError(false); setValue(suggested(j))
  }
  const inSection = available.filter(j => j.section === job.section)
  const onFloor = inSection.filter(j => j.floor === job.floor)
  const prefer = (list: Job[]) => list.find(j => j.trade === job.trade) ?? list[0]
  const options = [...new Set([25, 50, 75, 100, job.percent].filter(n => n > job.accepted))].sort((a,b) => a-b)
  return <section className="f3-worker">
    <h1>{primary.address}</h1>
    <div className="f3-paper">
      {sent ? <>
        <h2 role="status">{t.sent}</h2>
        <p>{t.location(sent)} · {sent.percent}%</p>
        {sent.status === 'pending' ? <Status t={t} status={sent.status}/> : <p>{t.accepted}</p>}
        <Link className="f3-action" to={url('owner')}>{t.owner}<ArrowRightIcon/></Link>
      </> : <>
        <div className="f3-choice">
          <select aria-label={t.sections} value={job.section} onChange={e => {
            const group = available.filter(j => j.section === e.target.value)
            const same = group.filter(j => j.floor === job.floor)
            choose(prefer(same.length ? same : group))
          }}>
            {[...new Set(available.map(j => j.section))].map(s => <option key={s} value={s}>{t.section(s)}</option>)}
          </select>
          <select aria-label={t.floorList} value={job.floor}
            onChange={e => choose(prefer(inSection.filter(j => j.floor === +e.target.value)))}>
            {[...new Set(inSection.map(j => j.floor))].map(f => <option key={f} value={f}>{t.floor(f)}</option>)}
          </select>
          <select aria-label={t.job} value={job.id} onChange={e => choose(onFloor.find(j => j.id === e.target.value)!)}>
            {onFloor.map(j => <option key={j.id} value={j.id}>{t.trade[j.trade]}</option>)}
          </select>
        </div>
        {job.status === 'pending' && <p>{t.replacePending(job.percent)}</p>}
        <input ref={file} type="file" accept="image/*" capture="environment" hidden aria-label={t.attach}
          onChange={e => { void attach(e.target.files?.[0]); e.target.value = '' }}/>
        {picture !== null ? <button className="f3-add" onClick={() => add(null)}>
          <Photo job={{...job, percent:value, localURL:picture || undefined}} t={t}/>{t.remove}<CloseIcon/></button> :
          <div className="f3-photo-options">
            <button type="button" className="f3-add" onClick={() => file.current?.click()}><CameraIcon size={34}/>{t.attach}</button>
            <button type="button" className="f3-text f3-sample" onClick={() => {reading.current++; setError(false); add('')}}>{t.add}</button>
          </div>}
        {error && <p role="alert">{t.problem}</p>}
        <fieldset><legend>{t.progress} · {t.stageNow} {job.accepted}%</legend>
          <div className="f3-pills">{options.map(n => <button key={n} aria-pressed={value === n} onClick={() => setValue(n)}>{n}%</button>)}</div>
        </fieldset>
        <button className="f3-action" disabled={picture === null} onClick={() => {
          const report = reportFrom(job, value, picture ?? '')
          save(report); setSent(report)
        }}>{job.status === 'pending' ? t.updateReport : t.send}<ArrowRightIcon/></button>
      </>}
      <p>{t.jobNote} {t.localSave}</p>
    </div>
  </section>
}
