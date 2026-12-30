import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRightIcon } from '../../components/icons'
import { FOUNDER } from '../../config/founder'
import type { Locale } from '../../i18n'
import type { LandingCopy } from './copy'
import { DemoHouseAnimation } from './DemoHouseAnimation'
import { PHONE_MEDIA, activeShotTheme, shotSize, shotSrc } from './shots'
import type { Scene } from './preview/scene'
import type { Block } from './preview/model'

const labels = {
  et: ['Varsti · korruste valik', 'Valige korrus', 'Näidismaja', 'Vaata rakendust', 'Kontakt'],
  ru: ['Скоро · выбор этажей', 'Выберите этаж', 'Демо-дом', 'Посмотреть интерфейс', 'Контакт'],
  en: ['Coming soon · floor selection', 'Select a floor', 'Sample building', 'View the app', 'Contact'],
}

function Preview({ locale }: { locale: Locale }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [selected, select] = useState<string | null>(null)
  const [live, setLive] = useState<{scene: Scene; block: Block} | null>(null)
  const [soon, floor, alt] = labels[locale]
  const [requested, request] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
  const theme = activeShotTheme()
  useEffect(() => {
    const canvas = ref.current!
    if (!requested || saveData) return
    const controller = new AbortController()
    let scene: Scene | undefined
    void Promise.all([import('./preview/scene'), import('./preview/model')]).then(async ([mod, { preview }]) => {
        if (controller.signal.aborted) return
        scene = await mod.createScene(canvas, id => {
          const key = id.split('-').slice(0, 2).join('-')
          select(old => old === key ? null : key)
        }, controller.signal)
        if (controller.signal.aborted) return scene.dispose()
        scene.update(preview, null)
        setLive({scene,block:preview})
      }).catch(() => { if (!controller.signal.aborted) setUnavailable(true) })
    return () => { controller.abort(); scene?.dispose() }
  }, [requested, saveData])
  useEffect(() => { live?.scene.update(live.block, selected) }, [live, selected])
  return <figure className="building" onKeyDown={e => { if (e.key === 'Escape') select(null) }}>
    <div className="building-image" data-live={!!live}>
      {(['light','dark'] as const).map(mode => <picture key={mode} className={'shot-'+mode}>
        <source media={PHONE_MEDIA} srcSet="/blueprint/hero-sm.webp"/>
        <img src="/blueprint/hero.webp" alt={alt} loading={theme === mode ? 'eager' : 'lazy'}
          fetchPriority={theme === mode ? 'high' : 'low'}/>
      </picture>)}
      <canvas ref={ref} aria-label={alt} aria-hidden={!live}/>
    </div>
    <figcaption><span className="demo-tag">{soon}</span> {alt}</figcaption>
    <div className="levels" role="group" aria-label={floor}>
      {!unavailable && !saveData && [1,2,3,4,5,6].map(n => {
        const key = (selected?.[0] ?? 'A') + '-' + n
        return <button type="button" key={n} aria-label={floor + ' ' + n} aria-pressed={selected === key}
          onClick={() => { request(true); select(selected === key ? null : key) }}>{n}</button>
      })}
    </div>
  </figure>
}

export function Hero({ copy, locale }: { copy: LandingCopy; locale: Locale }) {
  const h = copy.hero
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="in">
        <div className="hero-copy">
          <h1 id="hero-title">{h.title}</h1>
          <p className="sub"><b>BuildProof. </b>{h.subLead} <b>{h.subStrong}</b> {h.subTail}</p>
          <p className="trust"><b>{h.trustStrong}</b>{h.trust}</p>
          {FOUNDER && <a className="byline" href="#founder">{labels[locale][4]} · {FOUNDER.name}</a>}
          <div className="ctas">
            <Link className="btn btn-main" to="/access">{copy.nav.cta}<ArrowRightIcon /></Link>
            <a className="btn btn-ghost" href="#object">{h.ctaExample}</a>
          </div>
        </div>
        <Preview locale={locale}/>
      </div>
      <details className="in interface-demo">
        <summary>{labels[locale][3]}</summary>
        <div className="interface-grid">
          <figure className="shot bp-office">
            <div className="shot-frame rounded-card">
              {(['light','dark'] as const).map(mode => <picture key={mode} className={'app-'+mode}>
                <source media={PHONE_MEDIA} srcSet={shotSrc('phone', locale, mode)} {...shotSize('phone', locale)}/>
                <img src={shotSrc('desktop',locale,mode)} {...shotSize('desktop',locale)}
                  alt={h.shotAlt} loading="lazy" decoding="async"/>
              </picture>)}
            </div>
            <figcaption><span className="demo-tag">{h.demoTag}</span> {h.shotCaption}</figcaption>
          </figure>
          <DemoHouseAnimation copy={copy}/>
        </div>
      </details>
    </section>
  )
}
