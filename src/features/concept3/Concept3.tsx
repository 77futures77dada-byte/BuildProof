import { useLayoutEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { CloseIcon, Icon } from '../../components/icons'
import { changeLocale, currentLocale, isLocale, LOCALES } from '../../i18n'
import { hasStoredSession } from '../landing/session'
import { examples, revise, type Job } from '../concept2/model'
import { words } from './words'
import { Landing, Palettes } from './Landing'
import { Client, Owner, Worker } from './Product'
import './site.css'

export default function Concept3() {
  const { pathname, hash } = useLocation()
  const [query, setQuery] = useSearchParams()
  const lang = query.get('lang')
  const t = words(isLocale(lang) ? lang : currentLocale())
  const dark = (query.get('theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'
  const mode = dark ? 'dark' : 'light'
  const route = pathname.split('/')[2] || ''
  const paint = ['brick','zinc'].includes(query.get('paint') ?? '') ? query.get('paint')! : 'ink'
  const landing = !['w', 'owner', 'c'].includes(route)
  const signedIn = landing && hasStoredSession()
  const [primary, setPrimary] = useState(examples[0])
  const [open, setOpen] = useState(false)
  const site = query.has('site') ? Number(query.get('site')) : -1
  const url = (dest = '', project?: number) => '/concept3' + (dest ? '/' + dest : '') + '?lang=' + t.lang +
    '&theme=' + mode + (paint === 'ink' ? '' : '&paint=' + paint) + (project === undefined ? '' : '&site=' + project)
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
    const anchor = hash ? document.getElementById(hash.slice(1)) : null
    if (anchor) anchor.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash, site])

  return <div className="bp3" lang={t.lang} data-mode={mode} data-paint={paint} data-route={route}>
    <title>{'BuildProof · ' + (landing ? route === 'palettes' ? t.palettes : t.headline : route === 'owner' ? t.sites : route === 'c' ? t.clientTitle : t.reports)}</title>
    <header onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>
      <div className="f3-wrap f3-nav">
        <Link to={url()} className="f3-logo" onClick={() => setOpen(false)}>
          <svg width="37" height="38" viewBox="0 0 36 36" aria-hidden="true" fill="var(--ink3)">
            <path fillRule="evenodd" d="M2 2h32v32H2zm4 4v7h8V6zm12 0v7h12V6zM6 17v13h8V17zm12 0v13h12V17z"/><path d="M18 17l12 13H18z"/>
          </svg>BuildProof
        </Link>
        <div className="f3-tools">
          <select aria-label={copy.nav.language} value={t.lang} onChange={e => update('lang', e.target.value)}>
            {LOCALES.map(l => <option value={l} key={l}>{l.toUpperCase()}</option>)}
          </select>
          <button type="button" onClick={() => update('theme', dark ? 'light' : 'dark')} aria-label={t.mode} aria-pressed={dark}>
            <Icon strokeLinecap="round" strokeLinejoin="round">{dark
              ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/></>
              : <path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/>}</Icon>
          </button>
          <button type="button" className="f3-menu" aria-label={t.menu} aria-expanded={open} aria-controls="f3-links" onClick={() => setOpen(!open)}>
            {open ? <CloseIcon /> : <Icon><path d="M3 8h18M3 16h18"/></Icon>}
          </button>
        </div>
        <nav id="f3-links" data-open={open} onClick={() => setOpen(false)}>
          {landing ? <>
            <Link to={url() + "#how"}>{copy.how.eyebrow}</Link>
            <Link to={url() + "#price"}>{copy.price.eyebrow}</Link>
            <Link to={url() + "#faq"}>{copy.faq.eyebrow}</Link>
            <Link to={url() + "#contact"}>{copy.founder.contact}</Link>
            <Link to={signedIn ? '/dashboard' : '/login'} onClick={linkOut} className="f3-login">{signedIn ? copy.nav.toSites : copy.nav.login}</Link>
          </> : ['w','owner','c'].map((r, i) =>
            <Link to={url(r)} key={r} aria-current={route === r ? 'page' : undefined}>{t.roles[i]}</Link>)}
        </nav>
      </div>
    </header>
    {route === 'palettes' ? <Palettes {...props} /> : landing ? <Landing {...props} demo={primary} mode={mode} /> :
      <main className="f3-wrap f3-product">
        <div className="f3-version">{t.demoLabel} · {t.next}</div>
        {route === 'owner' ? <Owner {...product} site={site} /> :
          route === 'c' ? <Client {...props} primary={primary} /> : <Worker {...product} />}
      </main>}
  </div>
}
