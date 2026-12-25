/**
 * Company and data-processing facts shown in the landing footer, the
 * "Ваши данные" block and the pages Tingimused / Privaatsus / Andmetöötlus /
 * Kontakt (src/features/legal).
 *
 * Every value still in [square brackets] is a placeholder that a person has to
 * fill in (buildproof-decisions.md §6). `scripts/check-placeholders.mjs` runs
 * before `npm run build` and fails the build while any remain; set
 * ALLOW_PLACEHOLDERS=1 for preview builds.
 *
 * `null` means «does not apply» and is never shown, not even as «lisamata»:
 * there is no legal entity yet (owner, QA 2027-01 round 4), so there is no
 * registry code and no VAT number. Once an OÜ is registered, fill companyName,
 * registryCode and vatNumber and re-read the «Teenust osutab …» sentences in
 * src/features/legal/legalDocs.ts (they name the founder as the provider).
 */

export const LEGAL: Record<
  | 'founderName' | 'phone' | 'email' | 'companyName' | 'registryCode' | 'address' | 'vatNumber'
  | 'hosting' | 'emailProvider' | 'analytics' | 'dpaTimeline' | 'deleteAfterDays',
  string | null
> = {
  /** The person behind the product, shown in the hero and footer. */
  founderName: 'Artemi Nikolajev',
  phone: '+372 5646 9689',
  email: '77futures77dada@gmail.com',
  /** Estonian form; other languages in LEGAL_LOCALIZED. */
  companyName: 'BuildProof — ettevõte asutamisel',
  registryCode: null,
  /** Registered address of the company (äriregistri aadress); for now the city. */
  address: 'Tallinn',
  /** Estonian VAT number (KMKR). */
  vatNumber: null,
  /** Where photos and the database are stored, e.g. "Supabase, Frankfurt (DE)". */
  hosting: '[провайдер, страна — заполнить]',
  /** Transactional e-mail provider and country. */
  emailProvider: '[провайдер, страна]',
  /** Analytics provider, or none (Estonian form; others in LEGAL_LOCALIZED). No analytics script is loaded: the CSP in vercel.json allows only 'self'. */
  analytics: 'puudub',
  /** When the DPA will be ready (it is "по запросу" until then). */
  dpaTimeline: '[срок]',
  /** Days after the contract ends within which account data and photos are deleted, e.g. '30'. */
  deleteAfterDays: '[дней]',
}

export type LegalKey = keyof typeof LEGAL
export type LegalLocale = 'et' | 'en' | 'ru'

/** Values that read differently per language; the Estonian form is in LEGAL. */
export const LEGAL_LOCALIZED: Partial<Record<LegalKey, Partial<Record<LegalLocale, string>>>> = {
  companyName: { en: 'BuildProof — company in formation', ru: 'BuildProof — компания в процессе регистрации' },
  analytics: { en: 'none', ru: 'нет' },
}

/** A LEGAL value in the given language (falls back to the Estonian form). */
export function legalValue(key: LegalKey, locale: LegalLocale = 'et'): string | null {
  const value = LEGAL[key]
  if (value === null || isPlaceholder(value)) return value
  return LEGAL_LOCALIZED[key]?.[locale] ?? value
}

/**
 * The texts in src/features/legal/legalDocs.ts are drafts. While this is false
 * every legal page says «ülevaatamisel / under legal review»; set it to true
 * once a lawyer has approved them.
 */
export const LEGAL_REVIEWED = false

/** True while a value is still an unfilled [placeholder]. `null` (does not apply) is not a placeholder. */
export const isPlaceholder = (value: string | null) => value !== null && /^\[.*\]$/.test(value)

/** True when a value is filled and shown: not a placeholder, not empty, not `null`. */
export const isFilled = (value: string | null): value is string => value !== null && value.trim() !== '' && !isPlaceholder(value)
