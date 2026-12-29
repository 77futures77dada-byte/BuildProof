import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useLandingCopy } from './copy'
import { LandingLanguageSwitcher, LogoMark } from './parts'
import { Footer } from './InfoSections'
import { accessContacts, EMPTY_REQUEST, LIMITS, loadRequest, mailtoHref, requestProblem, requestText, saveRequest, sendRequest } from './accessRequest'
import type { AccessRequest, RequestProblem } from './accessRequest'
import './landing.css'

/**
 * `/access` — «Taotle ligipääsu». Every «Taotle ligipääsu — 30 päeva tasuta» leads here
 * while sign-up is closed. The request is sent to the server; if that fails it
 * stays in this browser and the visitor sends it by e-mail, phone or copied text.
 */
export function AccessPage() {
  const { copy, locale } = useLandingCopy()
  const a = copy.access
  const [req, setReq] = useState<AccessRequest>(() => loadRequest())
  const [problem, setProblem] = useState<RequestProblem>(null)
  const [copied, setCopied] = useState(false)
  const [phase, setPhase] = useState<'form' | 'sending' | 'sent' | 'failed'>('form')
  const textRef = useRef<HTMLParagraphElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const { phone, email } = accessContacts()

  useEffect(() => { saveRequest(req) }, [req])

  const set = (patch: Partial<AccessRequest>) => {
    setReq((r) => ({ ...r, ...patch }))
    setProblem(null)
  }
  const text = requestText(req, a)

  const toTitle = () => requestAnimationFrame(() => { window.scrollTo({ top: 0 }); titleRef.current?.focus({ preventScroll: true }) })

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (phase === 'sending') return
    const p = requestProblem(req)
    setProblem(p)
    if (p) return
    setCopied(false)
    setPhase('sending')
    const result = await sendRequest(req, locale)
    if (result === 'sent') {
      setPhase('sent')
      setReq(EMPTY_REQUEST)
    } else {
      // the manual send options replace the form
      setPhase('failed')
      set({ ready: true })
    }
    toTitle()
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      // No clipboard permission: select the text so a long press copies it.
      const node = textRef.current
      const sel = window.getSelection()
      if (node && sel) { const range = document.createRange(); range.selectNodeContents(node); sel.removeAllRanges(); sel.addRange(range) }
    }
  }

  return (
    <div className="lp bp-ink">
      <header className="nav">
        <div className="in">
          <Link className="logo" to="/" aria-label={copy.nav.home}>
            <LogoMark />
            <span className="word">BuildProof</span>
          </Link>
          <LandingLanguageSwitcher locale={locale} label={copy.nav.language} />
          <Link className="login" to="/login">{copy.nav.login}</Link>
        </div>
      </header>
      <main id="top">
        <section className="final access" aria-labelledby="access-title">
          <div className="in">
            <h1 id="access-title" ref={titleRef} tabIndex={-1}>{phase === 'sent' ? a.sentTitle : req.ready ? a.readyTitle : a.title}</h1>
            {phase === 'sent' ? (
              <div className="signup" data-access="sent">
                <p>{a.sentLead}</p>
                {email ? <p><a className="linkbtn" href={`mailto:${email}`}>{email}</a></p> : null}
                {phone ? <p><a className="linkbtn" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a></p> : null}
              </div>
            ) : req.ready ? (
              <div className="signup" data-access="ready">
                {phase === 'failed' ? <p role="alert">{a.sendFailed}</p> : null}
                <p>{phone || email ? a.readyLead : a.noContact}</p>
                <p className="reqtext" ref={textRef}>{text}</p>
                {email ? <a className="btn btn-main" href={mailtoHref(email, a.subject, text)}>{a.sendEmail}</a> : null}
                {phone ? <a className="btn btn-ghost" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{a.call(phone)}</a> : null}
                <button type="button" className={email || phone ? 'linkbtn' : 'btn btn-main'} onClick={() => void copyText()}>{a.copy}</button>
                <div className="note" role="status">{copied ? a.copied : ''}</div>
                <p className="hint">{a.kept}</p>
                <button type="button" className="linkbtn" onClick={() => { setPhase('form'); set({ ready: false }) }}>{a.edit}</button>
              </div>
            ) : (
              <>
                <p>{a.lead}</p>
                <p>{a.price}</p>
                <form className="signup" onSubmit={(e) => void submit(e)} noValidate>
                  <label htmlFor="access-name">{a.name}</label>
                  <input id="access-name" autoComplete="name" maxLength={LIMITS.name} value={req.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={problem === 'required' && !req.name.trim()} aria-describedby="access-note" />
                  <label htmlFor="access-company">{a.company}</label>
                  <input id="access-company" autoComplete="organization" maxLength={LIMITS.company} value={req.company} onChange={(e) => set({ company: e.target.value })} />
                  <label htmlFor="access-phone">{a.phone}</label>
                  <input id="access-phone" type="tel" maxLength={LIMITS.phone} aria-invalid={problem === 'invalidPhone'} inputMode="tel" autoComplete="tel" value={req.phone} onChange={(e) => set({ phone: e.target.value })} aria-describedby="access-note" />
                  <label htmlFor="access-email">{a.email}</label>
                  <input id="access-email" type="email" maxLength={LIMITS.email} inputMode="email" autoComplete="email" placeholder={a.emailPlaceholder} value={req.email} onChange={(e) => set({ email: e.target.value })} aria-invalid={problem === 'invalidEmail'} aria-describedby="access-note" />
                  <fieldset className="choices">
                    <legend>{a.objects}</legend>
                    {a.objectsOptions.map((label, i) => (
                      <label key={label} className={req.objects === i ? 'on' : undefined}>
                        <input type="radio" name="access-objects" checked={req.objects === i} onChange={() => set({ objects: i })} />
                        {label}
                      </label>
                    ))}
                  </fieldset>
                  <button className="btn btn-main" type="submit" disabled={phase === 'sending'} aria-busy={phase === 'sending'}>{phase === 'sending' ? a.sending : a.submit}</button>
                  <div id="access-note" className={`note${problem ? ' err' : ''}`} role="status">
                    {problem === 'required' ? a.required : problem === 'invalidEmail' ? a.invalidEmail : problem === 'invalidPhone' ? a.invalidPhone : ''}
                  </div>
                  <p className="hint">{a.kept}</p>
                </form>
              </>
            )}
            <p className="access-links">
              <Link className="linkbtn" to="/login">{a.login}</Link>
              <Link className="linkbtn" to="/">{a.home}</Link>
            </p>
          </div>
        </section>
      </main>
      <Footer copy={copy} />
    </div>
  )
}
