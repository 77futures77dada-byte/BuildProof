import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CloseIcon } from '../../components/icons'
import { type Block, type Job, summary, featured } from '../concept2/model'
import type { Scene } from '../concept2/scene'
import type { Words } from './words'
import { Photo, Status } from './Report'

interface Props {
  block: Block
  t: Words
  selected: string | null
  select: (id: string | null) => void
}

function Poster({ block, selected, select }: Props) {
  // Orthographic fallback using five rendered storey types and the same camera axes.
  const scale = 31 / Math.max(12 * block.sections.length * .86 + 10, block.floors * 3 + 9 + block.sections.length * 2)
  return <div className="f3-stack" aria-hidden="true">
    {block.jobs.filter(j => j.trade === 'structure').map(j => {
      const row = block.jobs.filter(k => k.floor === j.floor && k.section === j.section)
      const pending = row.find(k => k.status === 'pending')
      const suffix = pending?.trade === 'balconies' ? '-balcony' : pending?.trade === 'windows' ? '' :
        !j.percent ? '-zero' : summary(row) === 100 ? '-full' : '-work'
      const x = (block.sections.indexOf(j.section) - (block.sections.length - 1) / 2) * 12
      const y = (j.floor - (block.floors+1)/2) * 3.2
      const id = j.section + '-' + j.floor
      const active = selected === id || selected?.startsWith(id + '-')
      return <img key={id} alt="" draggable="false" data-active={active}
        src={'/astra-v2/floor' + suffix + '.webp'}
        onClick={() => select(active ? null : id)}
        style={{ width: scale*100+'%', left: (50 + x*.86*scale*100/31)+'%',
          top: (50 + (x*.208-y*.913)*scale*100/31)+'%' }} />
    })}
  </div>
}

function Building(props: Props) {
  const { block, selected, select, t } = props
  const host = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const live = useRef({ block, selected, select })
  const scene = useRef<Scene | null>(null)
  const [ready, setReady] = useState(false)
  const [fallback, setFallback] = useState(false)
  useLayoutEffect(() => {
    live.current = { block, selected, select }
    scene.current?.update(block, selected)
  }, [block, selected, select])
  useEffect(() => {
    const target = canvas.current!
    const ctrl = new AbortController()
    const { signal } = ctrl
    function fail() {
      if (signal.aborted) return
      scene.current?.dispose()
      scene.current = null
      setReady(false)
      setFallback(true)
    }
    target.addEventListener('webglcontextlost', fail, { signal })
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData: boolean } }
      if ((device.deviceMemory ?? 8) <= 2 || device.hardwareConcurrency <= 2 || device.connection?.saveData) return fail()
      void import('../concept2/scene').then(async ({ createScene }) => {
        if (signal.aborted) return
        const model = await createScene(target, id => {
          const now = live.current
          now.select(now.selected === id ? null : id)
        }, signal)
        if (signal.aborted) return model.dispose()
        scene.current = model
        model.update(live.current.block, live.current.selected)
        setReady(true)
      }).catch(fail)
    }, { rootMargin: '120px' })
    observer.observe(host.current!)
    return () => { ctrl.abort(); observer.disconnect(); scene.current?.dispose(); scene.current = null }
  }, [])
  return <div className="f3-model" ref={host} data-render={ready ? 'webgl' : fallback ? 'poster' : 'loading'}>
    {!ready && <Poster {...props}/>}
    <canvas ref={canvas} aria-hidden="true" />
    {selected && <button className="f3-reset" aria-label={t.close} onClick={() => select(null)}><CloseIcon/></button>}
    {fallback && <span className="f3-static">WebP</span>}
  </div>
}

export function Explorer(props: Props) {
  const { block, selected, select, t } = props
  const wrap = useRef<HTMLDivElement>(null)
  const [last, setLast] = useState(block.jobs.find(j => j.id === featured) ?? block.jobs[0])
  const active = block.jobs.find(j => selected === j.id || selected === j.section + '-' + j.floor)
  const { floor, section } = active ?? last
  const row = block.jobs.filter(j => j.floor === floor && j.section === section)
  const selectedJob = row.find(j => j.id === selected)
  const detail = selectedJob ?? row.find(j => j.status === 'pending') ?? [...row].sort((a,b) => b.date.localeCompare(a.date)).find(j => j.percent > 0) ?? row[0]
  const pick = (job: Job, id: string) => {
    setLast(job)
    select(id === selected ? null : id)
    if (matchMedia('(max-width: 800px)').matches) {
      const area = wrap.current
      if (area && area.getBoundingClientRect().top < -120) area.scrollIntoView({ block: 'start' })
    }
  }
  useEffect(() => {
    if (!selected) return
    const reset = (e: KeyboardEvent) => { if (e.key === 'Escape') select(null) }
    window.addEventListener('keydown', reset)
    return () => window.removeEventListener('keydown', reset)
  }, [selected, select])
  return <div className="f3-explorer" ref={wrap}>
    <div className="f3-figure">
      <Building {...props} select={id => {
        const job = block.jobs.find(j => j.id === id || j.section + '-' + j.floor === id)
        if (job) setLast(job)
        select(id)
      }}/>
      <div className="f3-legend">{(['none','work','pending','confirmed'] as const).map(s =>
        <Status key={s} t={t} status={s}/>)}</div>
    </div>
    <div className="f3-inspector f3-paper">
      <div className="f3-pills" role="group" aria-label={t.sections}>
        {block.sections.map(s => <button key={s} aria-pressed={section === s}
          onClick={() => pick(block.jobs.find(j => j.floor === floor && j.section === s)!, s+'-'+floor)}>{t.section(s)}</button>)}
      </div>
      <div className="f3-levels" role="group" aria-label={t.floorList}>
        {Array.from({ length: block.floors }, (_, i) => <button key={i} aria-pressed={floor === i+1} aria-label={t.floor(i+1)}
          onClick={() => pick(block.jobs.find(j => j.floor === i+1 && j.section === section)!, section+'-'+(i+1))}>{i+1}</button>)}
      </div>
      <div className="f3-record" aria-live="polite">
        <Photo key={detail.id} job={detail} t={t}/>
        <div><h3>{t.section(section)} · {t.floor(floor)}</h3>
          {selected === section + '-' + floor && <div>{t.countedOnFloor} · {summary(row)}%</div>}
          <strong>{t.trade[detail.trade]} · {detail.percent}%</strong>
          <Status t={t} status={detail.status}/>
          {detail.status === 'pending' && <div>{t.stageNow} {detail.accepted}%</div>}
          {detail.percent ? <p>{detail.person} · {detail.date}</p> : <p>{t.noReport}</p>}
        </div>
      </div>
      <div className="f3-trades">
        {row.map(j => <button key={j.id} aria-pressed={selected === j.id} onClick={() => pick(j, j.id)}>
          <span className={'f3-dot ' + j.status}/><span>{t.trade[j.trade]}</span>
          <span className="sr-only">{t.status[j.status]}</span><strong>{j.percent}%</strong>
        </button>)}
      </div>
    </div>
  </div>
}
