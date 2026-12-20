import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useLandingCopy } from './copy'
import { LandingLanguageSwitcher, LogoMark } from './parts'
import { Footer } from './InfoSections'
import { accessContacts, loadRequest, mailtoHref, requestProblem, requestText, saveRequest } from './accessRequest'
import type { AccessRequest, RequestProblem } from './accessRequest'
import './landing.css'

/**
 * `/access` — «Taotle ligipääsu». Every «Alusta — 30 päeva tasuta» leads here
 * while sign-up is closed. The request is kept in this browser as it is typed
 * and sent by the visitor: e-mail, phone or copied text (see accessRequest.ts).
 */
export function AccessPage() {
  const { copy, locale } = useLandingCopy()
  const a = copy.access
  const [req, setReq] = useState<AccessRequest>(() => loadRequest())
  const [problem, setProblem] = useState<RequestProblem>(null)
  const [copied, setCopied] = useState(false)
  const textRef = useRef<HTMLParagraphElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const { phone, email } = accessContacts()

  useEffect(() => { saveRequest(req) }, [req])

  const set = (patch: Partial<AccessRequest>) => {
    setReq((r) => ({ ...r, ...patch }))
    setProblem(null)
  }
  const text = requestText(req, a)

  function submit(e: FormEvent) {
    e.preventDefault()
    const p = requestProblem(req)
    setProblem(p)
    if (!p) {
      setCopied(false)
      set({ ready: true })
      // the send options replace the form: start reading from the title
      requestAnimationFrame(() => { window.scrollTo({ top: 0 }); titleRef.current?.focus({ preventScroll: true }) })
    }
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
    <div className="lp">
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
            <h1 id="access-title" ref={titleRef} tabIndex={-1}>{req.ready ? a.readyTitle : a.title}</h1>
            {req.ready ? (
              <div className="signup" data-access="ready">
                <p>{phone || email ? a.readyLead : a.noContact}</p>
                <p className="reqtext" ref={textRef}>{text}</p>
                {email ? <a className="btn btn-main" href={mailtoHref(email, a.subject, text)}>{a.sendEmail}</a> : null}
                {phone ? <a className="btn btn-ghost" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{a.call(phone)}</a> : null}
                <button type="button" className={email || phone ? 'linkbtn' : 'btn btn-main'} onClick={() => void copyText()}>{a.copy}</button>
                <div className="note" role="status">{copied ? a.copied : ''}</div>
                <p className="hint">{a.kept}</p>
                <button type="button" className="linkbtn" onClick={() => set({ ready: false })}>{a.edit}</button>
              </div>
            ) : (
              <>
                <p>{a.lead}</p>
                <p>{a.price}</p>
                <form className="signup" onSubmit={submit} noValidate>
                  <label htmlFor="access-name">{a.name}</label>
                  <input id="access-name" autoComplete="name" value={req.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={problem === 'required' && !req.name.trim()} aria-describedby="access-note" />
                  <label htmlFor="access-company">{a.company}</label>
                  <input id="access-company" autoComplete="organization" value={req.company} onChange={(e) => set({ company: e.target.value })} />
                  <label htmlFor="access-phone">{a.phone}</label>
                  <input id="access-phone" type="tel" inputMode="tel" autoComplete="tel" value={req.phone} onChange={(e) => set({ phone: e.target.value })} aria-describedby="access-note" />
                  <label htmlFor="access-email">{a.email}</label>
                  <input id="access-email" type="email" inputMode="email" autoComplete="email" placeholder={a.emailPlaceholder} value={req.email} onChange={(e) => set({ email: e.target.value })} aria-invalid={problem === 'invalidEmail'} aria-describedby="access-note" />
                  <fieldset className="choices">
                    <legend>{a.objects}</legend>
                    {a.objectsOptions.map((label, i) => (
                      <label key={label} className={req.objects === i ? 'on' : undefined}>
                        <input type="radio" name="access-objects" checked={req.objects === i} onChange={() => set({ objects: i })} />
                        {label}
                      </label>
                    ))}
                  </fieldset>
                  <button className="btn btn-main" type="submit">{a.submit}</button>
                  <div id="access-note" className={`note${problem ? ' err' : ''}`} role="status">
                    {problem === 'required' ? a.required : problem === 'invalidEmail' ? a.invalidEmail : ''}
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
