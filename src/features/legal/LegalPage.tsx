import { WindowMark } from '../../components/WindowMark'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { isFilled, isPlaceholder, LEGAL, LEGAL_REVIEWED, legalValue } from '../../config/legal'
import type { LegalKey } from '../../config/legal'
import { LanguageSwitcher } from '../../components/LanguageSwitcher'
import { currentLocale } from '../../i18n'
import { LEGAL_DOC_IDS, LEGAL_DOCS, LEGAL_PATHS, LEGAL_UI, resolveOptional, splitValues } from './legalDocs'
import type { LegalDocId, LegalLang } from './legalDocs'

/**
 * A LEGAL value; a missing one is marked as missing, its [placeholder] never
 * shows; one that does not apply (`null`) shows nothing. `named`: the text right before already names the value («registrikood
 * {registryCode}»), so the mark says only «lisamata».
 */
function Value({ name, lang, named }: { name: LegalKey; lang: LegalLang; named: boolean }) {
  const value = legalValue(name, lang)
  if (value === null) return null
  if (isFilled(value)) return <>{value}</>
  const ui = LEGAL_UI[lang]
  return <mark data-missing={name} className="rounded-sm bg-warn-bg px-1 text-fg">{named ? ui.missing : `${ui.labels[name]}: ${ui.missing}`}</mark>
}

const notApplicable = (key: LegalKey) => LEGAL[key] === null

function Text({ text, lang }: { text: string; lang: LegalLang }) {
  const parts = splitValues(resolveOptional(text, notApplicable))
  return <>{parts.map((part, i) => {
    if (typeof part === 'string') return part
    const before = parts[i - 1]
    const named = typeof before === 'string' && before.toLowerCase().replace(/[\s:]+$/, '').endsWith(LEGAL_UI[lang].labels[part.key].toLowerCase())
    return <Value key={i} name={part.key} lang={lang} named={named} />
  })}</>
}

const hasMissing = () => (Object.keys(LEGAL) as LegalKey[]).some((k) => { const v = LEGAL[k]; return v !== null && (isPlaceholder(v) || v.trim() === '') })

/**
 * Tingimused / Privaatsus / Andmetöötlus / Kontakt (QA 2027-01 R1-2). Estonian
 * and English; the Russian UI shows the English text with a note.
 */
export function LegalPage({ doc }: { doc: LegalDocId }) {
  useTranslation() // re-render on language change
  const locale = currentLocale()
  const lang: LegalLang = locale === 'et' ? 'et' : 'en'
  const ui = LEGAL_UI[lang]
  const d = LEGAL_DOCS[lang][doc]
  return (
    <div className="bp-ink public-page flex min-h-svh flex-col bg-page text-fg">
      <header className="border-b border-line flex flex-wrap items-center justify-between gap-3 px-4 py-2">
        <Link
          to="/"
          aria-label={ui.home}
          className="inline-flex min-h-12 items-center rounded-control px-1 text-h3 text-fg no-underline focus-visible:outline-3 focus-visible:outline-focus"
        >
          <span className="bp-mark"><WindowMark />BuildProof</span>
        </Link>
        <LanguageSwitcher />
      </header>
      <main className="flex flex-1 flex-col items-center px-4 pt-4 pb-10">
        <article lang={lang} className="flex w-full max-w-[720px] flex-col gap-5">
          {locale === 'ru' ? <p lang="ru" className="m-0 text-body text-muted">{ui.ruNote}</p> : null}
          {LEGAL_REVIEWED ? null : (
            <p role="note" data-legal-review className="m-0 rounded-control border border-warn-border bg-warn-bg px-4 py-3 text-body text-fg">
              {ui.review}
              {hasMissing() ? <><br />{ui.missingNote}</> : null}
            </p>
          )}
          <h1 className="m-0 text-h1 text-fg">{d.title}</h1>
          <p className="m-0 text-body text-muted">{ui.version}</p>
          <p className="m-0 text-body text-fg">{d.lead}</p>
          {d.sections.map((s) => (
            <section key={s.h} className="flex flex-col gap-2">
              <h2 className="m-0 text-h3 text-fg">{s.h}</h2>
              {s.ul ? (
                <ul className="m-0 flex flex-col gap-1 pl-5 text-body text-fg">
                  {s.ul.filter((li) => resolveOptional(li, notApplicable).trim() !== '').map((li) => <li key={li}><Text text={li} lang={lang} /></li>)}
                </ul>
              ) : null}
              {s.p?.map((p) => <p key={p} className="m-0 text-body text-fg"><Text text={p} lang={lang} /></p>)}
            </section>
          ))}
          <nav aria-label={ui.otherDocs} className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-4 text-body">
            {LEGAL_DOC_IDS.map((id) => (
              <Link key={id} to={LEGAL_PATHS[id]} aria-current={id === doc ? 'page' : undefined} className="inline-flex min-h-12 items-center text-link">
                {LEGAL_DOCS[lang][id].short}
              </Link>
            ))}
            <Link to="/" className="inline-flex min-h-12 items-center text-link">{ui.home}</Link>
          </nav>
        </article>
      </main>
    </div>
  )
}

export default LegalPage
