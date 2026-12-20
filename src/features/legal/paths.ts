/** Addresses of the legal pages; tiny on purpose, the main chunk imports it (texts live in legalDocs.ts). */
export type LegalDocId = 'terms' | 'privacy' | 'dpa' | 'contact'

/** Estonian address of each page; the English one is an alias of the same page. */
export const LEGAL_PATHS: Record<LegalDocId, string> = {
  terms: '/tingimused',
  privacy: '/privaatsus',
  dpa: '/andmetootlus',
  contact: '/kontakt',
}
export const LEGAL_ALIASES: Record<LegalDocId, string> = {
  terms: '/terms',
  privacy: '/privacy',
  dpa: '/dpa',
  contact: '/contact',
}
export const LEGAL_DOC_IDS: LegalDocId[] = ['terms', 'privacy', 'dpa', 'contact']
