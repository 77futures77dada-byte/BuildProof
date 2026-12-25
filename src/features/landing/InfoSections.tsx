import { Link } from 'react-router-dom'
import { FOUNDER } from '../../config/founder'
import { priceTable } from '../../config/pricing'
import { isFilled, legalValue } from '../../config/legal'
import type { LegalKey } from '../../config/legal'
import { currentLocale } from '../../i18n'
import { legalContact } from '../../lib/emailGate'
import type { LandingCopy } from './copy'
import { CheckIcon, CrossIcon } from './parts'
import { ThemeSwitcher } from '../../components/ThemeSwitcher'
import { LEGAL_PATHS } from '../legal/paths'

export function TrustSection({ copy }: { copy: LandingCopy }) {
  const t = copy.trust
  const locale = currentLocale()
  const field = (label: string, key: LegalKey) => {
    const value = legalValue(key, locale)
    return isFilled(value) ? `${label}: ${value}` : null
  }
  const dataFields = [
    field(t.hosting, 'hosting'),
    field(t.email, 'emailProvider'),
    field(t.analytics, 'analytics'),
    field(t.dpa, 'dpaTimeline'),
  ].filter(Boolean)
  return (
    <section className="sec alt" id="trust" aria-labelledby="trust-title">
      <div className="in">
        <div className="sec-head">
          <div className="eyebrow">{t.eyebrow}</div>
          <h2 id="trust-title">{t.title}</h2>
          <p>{t.lead}</p>
        </div>
        <div className="two">
          <div className="card">
            <h3>{t.keptTitle}</h3>
            <ul>
              {t.kept.map((item) => (
                <li key={item.strong}>
                  <CheckIcon />
                  <span>
                    <b>{item.strong}</b> {item.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card no">
            <h3>{t.notTitle}</h3>
            <ul>
              {t.not.map((item) => (
                <li key={item.strong}>
                  <CrossIcon />
                  <span>
                    <b>{item.strong}</b> {item.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card wide" id="data">
            <h3>{t.dataTitle}</h3>
            <p>{t.dataText}</p>
            {dataFields.length ? <p className="sub-host">{dataFields.join(' · ')}</p> : null}
          </div>
        </div>
      </div>
    </section>
  )
}

export function PricingSection({ copy }: { copy: LandingCopy }) {
  const p = copy.price
  return (
    <section className="sec" id="price" aria-labelledby="price-title">
      <div className="in">
        <div className="sec-head">
          <div className="eyebrow">{p.eyebrow}</div>
          <h2 id="price-title">{p.title}</h2>
          <p>{p.lead}</p>
        </div>
        <div className="price-grid">
          <div>
            <table>
              <thead>
                <tr>
                  <th scope="col">{p.colObjects}</th>
                  <th scope="col">{p.colPrice}</th>
                </tr>
              </thead>
              <tbody>
                {priceTable().map((row) => (
                  <tr key={row.objects} className={row.capped ? 'cap' : undefined}>
                    <td>{row.capped ? p.capRow : p.row(row.objects)}</td>
                    <td className="n">{row.eur} €</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="vat">{p.invoice}</p>
          </div>
          <div className="price-side">
            <div className="ex">
              <span className="eyebrow">{p.exampleEyebrow}</span>
              <b>{p.exampleTitle}</b>
              <span>{p.exampleMath}</span>
            </div>
            <div className="card">
              <ul>
                {p.included.map((line) => (
                  <li key={line}>
                    <CheckIcon />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="day31">
              <b>{p.day31Strong}</b>
              {p.day31}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}

export function FaqSection({ copy }: { copy: LandingCopy }) {
  const f = copy.faq
  return (
    <section className="sec alt" id="faq" aria-labelledby="faq-title">
      <div className="in">
        <div className="sec-head">
          <div className="eyebrow">{f.eyebrow}</div>
          <h2 id="faq-title">{f.title}</h2>
        </div>
        <div className="faq">
          {f.items.map((item, i) => (
            <details key={item.q} open={i === 0}>
              <summary>{item.q}</summary>
              <p>
                {item.strong && <b>{item.strong} </b>}
                {item.a}
                {item.contact ? <FaqContact /> : null}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Footer({ copy }: { copy: LandingCopy }) {
  const f = copy.footer
  const locale = currentLocale()
  const filled = (key: LegalKey) => { const v = legalValue(key, locale); return isFilled(v) ? v : null }
  const companyName = filled('companyName')
  const registry = filled('registryCode')
  const vat = filled('vatNumber')
  const { phone, email } = legalContact()
  const hasLegal = companyName || registry || vat
  const hasContact = phone || email
  return (
    <footer>
      <div className="in">
        <div>
          <b>BuildProof</b>
          <br />
          {hasLegal ? <>
            {companyName ? <><br />{companyName}</> : null}
            {registry ? <><br />{f.registry} {registry}</> : null}
            {vat ? <> · {f.vat} {vat}</> : null}
          </> : null}
        </div>
        {hasContact ? <div>
          <b>{f.contact}</b>
          {phone ? <><br /><a href={`tel:${phone.replace(/\s+/g, '')}`}>{phone}</a></> : null}
          {email ? <><br /><a href={`mailto:${email}`}>{email}</a></> : null}
        </div> : null}
        {/* QA 2027-01 R1-2: terms, privacy, DPA and contact pages (src/features/legal) */}
        <nav aria-label={f.docs} className="docs">
          <b>{f.docs}</b>
          <br /><Link to={LEGAL_PATHS.terms}>{f.terms}</Link>
          <br /><Link to={LEGAL_PATHS.privacy}>{f.privacy}</Link>
          <br /><Link to={LEGAL_PATHS.dpa}>{f.dpa}</Link>
          <br /><Link to={LEGAL_PATHS.contact}>{f.contact}</Link>
        </nav>
        {/* theme: moved here from the header so the header never cuts a word (owner 2026-12-02) */}
        <div className="theme"><ThemeSwitcher /></div>
      </div>
    </footer>
  )
}

/** «Кто делает»: only once the owner has filled src/config/founder.ts; no photo. */
export function FounderSection({ copy }: { copy: LandingCopy }) {
  if (!FOUNDER) return null
  const f = copy.founder
  const { phone, email } = legalContact()
  return (
    <section className="sec" id="founder" aria-labelledby="founder-title">
      <div className="in founder">
        <div className="eyebrow">{f.eyebrow}</div>
        <h2 id="founder-title">{FOUNDER.name}</h2>
        {FOUNDER.about.length > 0 ? (
          <ul>
            {FOUNDER.about.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}
        <p className="founder-contact">
          {f.contact}: {phone || email ? (
            <>
              {phone ? <a href={`tel:${phone.replace(/\s+/g, '')}`}>{phone}</a> : null}
              {phone && email ? ' · ' : null}
              {email ? <a href={`mailto:${email}`}>{email}</a> : null}
            </>
          ) : FOUNDER.contact}
        </p>
      </div>
    </section>
  )
}

/** «Kirjutage meile» in the FAQ: BuildProof's e-mail and phone from src/config/legal.ts, as links (QA 2027-01 round 4). */
function FaqContact() {
  const { phone, email } = legalContact()
  if (!phone && !email) return null
  return (
    <span data-faq-contact>
      {' '}
      {email ? <a href={`mailto:${email}`}>{email}</a> : null}
      {phone && email ? ', ' : null}
      {phone ? <a href={`tel:${phone.replace(/\s+/g, '')}`}>{phone}</a> : null}
    </span>
  )
}
