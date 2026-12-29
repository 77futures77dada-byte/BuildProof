import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { changeLocale, currentLocale } from '../../i18n'
import { ArrowRightIcon, CheckIcon, CloseIcon, Icon, PlayIcon } from '../../components/icons'
import { et, ru, type Copy } from './copy'
import { Client, Owner, Worker } from './Demo'
import './concept.css'

export interface Preview {
  t: Copy
  href: (page: string) => string
}

function Landing({ t, href, confirmed }: Preview & { confirmed: number }) {
  const request = () => void changeLocale(t === ru ? 'ru' : 'et', false)
  return <>
    <section className="a-hero">
      <div className="a-copy">
        <div className="a-kicker"><i />{t.audience}</div>
        <h1>{t.title[0]}<br />{t.title[1]}<span aria-hidden="true">.</span></h1>
        <p>{t.intro}</p>
        <div className="a-actions">
          <Link className="a-btn" to="/access" onClick={request}>{t.trial}<ArrowRightIcon /></Link>
          <Link className="a-link" to={href('owner')}><PlayIcon size={22} />{t.demo}</Link>
        </div>
      </div>
      <div className="a-drawing">
        <img className="a-house" src="/astra/house.webp" srcSet="/astra/house-sm.webp 720w, /astra/house.webp 1440w"
          sizes="(max-width: 760px) 100vw, (max-width: 1440px) 50vw, 720px"
          alt={t.house} width="1440" height="960" fetchPriority="high" />
        <svg className="a-leader" viewBox="0 0 600 400" fill="none" aria-hidden="true">
          <path d="M160 163 89 234v134" stroke="var(--ink)" strokeWidth="1.5" />
          <circle cx="160" cy="163" r="17" fill="var(--mark)" opacity=".32" />
          <circle cx="160" cy="163" r="8" fill="var(--mark)" stroke="var(--panel)" strokeWidth="3" />
        </svg>
        <Link className="a-float" to={href('overview')}>
          <img width="66" height="66" src="/astra/frame.webp" srcSet="/astra/frame@2x.webp 2x" alt="" />
          <div><strong>{t.stages[1]} · {confirmed}%</strong><span className="a-ok"><CheckIcon size={19} />{t.approved}</span></div>
        </Link>
      </div>
    </section>
    <section className="a-how" id="how">
      <h2>{t.how}</h2>
      <div className="a-steps">{['w', 'owner', 'c'].map((route, i) =>
        <Link key={route} to={href(route)}>
          <div className="a-line">
            <span className="a-number">0{i + 1}</span><h3>{t.roles[i]}</h3><ArrowRightIcon />
          </div>
          <p>{t.steps[i]}</p>
        </Link>)}
      </div>
    </section>
    <section id="price" className="a-price">
      <div><h2>{t.cost}</h2><p>{t.terms}</p></div>
      <div><p>{t.accessHint}</p>
        <Link className="a-btn" to="/access" onClick={request}>{t.access}<ArrowRightIcon /></Link>
        <p>{t.trial} · {t.noCard}</p>
      </div>
    </section>
  </>
}

export default function Concept() {
  const { pathname, hash } = useLocation()
  const [params, setParams] = useSearchParams()
  const lang = (params.get('lang') ?? currentLocale()) === 'ru' ? 'ru' : 'et'
  const t = lang === 'ru' ? ru : et
  const dark = (params.get('theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState<number | null>(90)
  const [confirmed, setConfirmed] = useState(50)
  const menu = useRef<HTMLButtonElement>(null)
  const page = pathname.split('/')[2] || ''
  const landing = !['w', 'owner', 'overview', 'c'].includes(page)
  const href = (dest: string) => '/concept' + (dest ? '/' + dest : '') + '?lang=' + lang + '&theme=' + (dark ? 'dark' : 'light')
  const preview = { href, t }
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    next.set(key, value)
    setParams(next, { replace: true, preventScrollReset: true })
  }
  useLayoutEffect(() => {
    if (hash === '#how' || hash === '#price') document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash])
  useEffect(() => {
    const label = ({ owner: t.sites, overview: t.overview, c: t.view, w: t.report } as Record<string, string>)[page]
    document.title = (label || t.title.join(' ')) + ' · BuildProof'
  }, [page, t])

  const nav = landing
    ? [['#how', t.how], ['#price', t.price], [href('owner'), t.demo]]
    : [[href('w'), t.roles[0]], [href('owner'), t.roles[1]], [href('c'), t.roles[2]]]
  return <div className="astra" lang={lang} data-mode={dark ? 'dark' : 'light'} data-page={page}
    onKeyDown={e => { if (e.key === 'Escape' && open) { setOpen(false); menu.current?.focus() } }}>
    <header>
      <div className="a-wrap a-head">
        <Link to={href('')} className="a-logo" onClick={() => setOpen(false)}>
          <svg width="37" height="38" viewBox="0 0 36 36" aria-hidden="true" fill="var(--mark)">
            <path d="M1 10 18 1l17 9-7 4-10-5-10 5 10 5 17-9v8L18 27 1 18z" />
            <path d="m1 21 17 9 17-9v6l-17 9-17-9z" />
          </svg>BuildProof
        </Link>
        <div className="a-tools">
          <button onClick={() => update('lang', lang === 'ru' ? 'et' : 'ru')} aria-label={t.language}>
            {lang.toUpperCase()}<Icon size={16}><path d="m5 9 7 7 7-7" /></Icon>
          </button>
          <button aria-label={t.theme} aria-pressed={dark} onClick={() => update('theme', dark ? 'light' : 'dark')}>
            <Icon size={23} strokeLinecap="round" strokeLinejoin="round">{dark
              ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19" /></>
              : <path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z" />}</Icon>
          </button>
          {landing && <Link className="a-btn a-ink" to="/access" onClick={() => void changeLocale(lang, false)}>{t.access}</Link>}
          <button className="a-menu" ref={menu} aria-label={t.menu} aria-expanded={open} aria-controls="a-nav" onClick={() => setOpen(!open)}>
            {open ? <CloseIcon /> : <Icon><path d="M3 8h18M3 16h18" /></Icon>}
          </button>
        </div>
        <nav id="a-nav" data-open={open}>
          {!landing && <span className="a-badge">{t.sample}</span>}
          {nav.map(([url, name]) => url.startsWith('#')
            ? <a key={url} href={url} onClick={() => setOpen(false)}>{name}</a>
            : <Link key={url} to={url} aria-current={url === href(page === 'overview' ? 'owner' : page) ? 'page' : undefined}
                onClick={() => setOpen(false)}>{name}</Link>)}
        </nav>
      </div>
    </header>
    <main className="a-wrap">
      {landing ? <Landing {...preview} confirmed={confirmed} /> : page === 'w'
        ? <Worker {...preview} confirmed={confirmed} send={setPending} />
        : page === 'c' ? <Client {...preview} confirmed={confirmed} />
        : <Owner {...preview} confirmed={confirmed} pending={pending} overview={page === 'overview'}
            approve={() => { if (pending) { setConfirmed(pending); setPending(null) } }} />}
    </main>
  </div>
}
