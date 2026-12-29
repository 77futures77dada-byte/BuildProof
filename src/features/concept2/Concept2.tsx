import { useLayoutEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { CloseIcon, Icon } from '../../components/icons'
import { changeLocale, currentLocale, isLocale, LOCALES } from '../../i18n'
import { hasStoredSession } from '../landing/session'
import { examples, revise, type Job } from './model'
import { words } from './words'
import { Landing } from './Landing'
import { Client, Owner, Worker } from './Product'
import './site.css'

export default function Concept2() {
  const { pathname, hash } = useLocation()
  const [query, setQuery] = useSearchParams()
  const lang = query.get('lang')
  const t = words(isLocale(lang) ? lang : currentLocale())
  const dark = (query.get('theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'
  const mode = dark ? 'dark' : 'light'
  const route = pathname.split('/')[2] || ''
  const landing = !['w', 'owner', 'c'].includes(route)
  const signedIn = landing && hasStoredSession()
  const [primary, setPrimary] = useState(examples[0])
  const [open, setOpen] = useState(false)
  const site = query.has('site') ? Number(query.get('site')) : -1
  const url = (dest = '', project?: number) => '/concept2' + (dest ? '/' + dest : '') + '?lang=' + t.lang +
    '&theme=' + mode + (project === undefined ? '' : '&site=' + project)
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(query)
    next.set(key, value)
    setQuery(next, { replace: true })
  }
  const linkOut = () => void changeLocale(t.lang, false)
  const props = { t, url }
  const product = { ...props, primary, save: (job: Job) => setPrimary(b => revise(b, job)) }
  const { copy } = t
  useLayoutEffect(() => {
    const anchor = document.getElementById(hash.slice(1))
    if (anchor) anchor.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash, site])

  return <div className="bp2" lang={t.lang} data-mode={mode} data-route={route}>
    <title>{'BuildProof · ' + (landing ? t.headline + ' ' + t.second : route === 'owner' ? t.sites : route === 'c' ? t.clientTitle : t.reports)}</title>
    <header onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>
      <div className="b-wrap b-nav">
        <Link to={url()} className="b-logo" onClick={() => setOpen(false)}>
          <svg width="37" height="38" viewBox="0 0 36 36" aria-hidden="true" fill="var(--hot)">
            <path d="M1 10 18 1l17 9-7 4-10-5-10 5 10 5 17-9v8L18 27 1 18zM1 21l17 9 17-9v6l-17 9-17-9z"/>
          </svg>BuildProof
        </Link>
        <div className="b-tools">
          <select aria-label={copy.nav.language} value={t.lang} onChange={e => update('lang', e.target.value)}>
            {LOCALES.map(l => <option value={l} key={l}>{l.toUpperCase()}</option>)}
          </select>
          <button type="button" onClick={() => update('theme', dark ? 'light' : 'dark')} aria-label={t.mode} aria-pressed={dark}>
            <Icon strokeLinecap="round" strokeLinejoin="round">{dark
              ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/></>
              : <path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/>}</Icon>
          </button>
          <button type="button" className="b-menu" aria-label={t.menu} aria-expanded={open} aria-controls="b-links" onClick={() => setOpen(!open)}>
            {open ? <CloseIcon /> : <Icon><path d="M3 8h18M3 16h18"/></Icon>}
          </button>
        </div>
        <nav id="b-links" data-open={open} onClick={() => setOpen(false)}>
          {landing ? <>
            <a href="#how">{copy.how.eyebrow}</a>
            <a href="#price">{copy.price.eyebrow}</a>
            <a href="#faq">{copy.faq.eyebrow}</a>
            <a href="#contact">{copy.founder.contact}</a>
            <Link to={signedIn ? '/dashboard' : '/login'} onClick={linkOut} className="b-login">{signedIn ? copy.nav.toSites : copy.nav.login}</Link>
          </> : ['w','owner','c'].map((r, i) =>
            <Link to={url(r)} key={r} aria-current={route === r ? 'page' : undefined}>{t.roles[i]}</Link>)}
        </nav>
      </div>
    </header>
    {landing ? <Landing {...props} /> :
      <main className="b-wrap b-product">
        <div className="b-version">{t.next} · {copy.hero.demoTag}</div>
        {route === 'owner' ? <Owner {...product} site={site} /> :
          route === 'c' ? <Client {...props} primary={primary} /> : <Worker {...product} />}
      </main>}
  </div>
}
