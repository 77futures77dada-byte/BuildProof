/**
 * Tab and history title per route (QA 2027-01 R1-39, WCAG 2.4.2): «<page> ·
 * BuildProof», so open tabs and the back-button list can be told apart. The
 * landing keeps its full title, the one its link preview shows.
 */
import { LEGAL_ALIASES, LEGAL_DOC_IDS, LEGAL_PATHS, type LegalDocId } from '../features/legal/paths'

export type PageTitleKey =
  | 'landing' | 'access' | 'login' | 'dashboard' | 'tariff' | 'review' | 'worker' | 'client'
  | 'overview' | 'today' | 'stages' | 'photos' | 'tasks' | 'issues' | 'settings' | 'links' | 'notFound'
  | LegalDocId

const PROJECT_TABS = new Set<PageTitleKey>(['today', 'stages', 'photos', 'tasks', 'issues', 'settings', 'links'])

const EXACT: Record<string, PageTitleKey> = {
  '/': 'landing',
  '/en': 'landing',
  '/ru': 'landing',
  '/access': 'access',
  '/login': 'login',
  '/dashboard': 'dashboard',
  '/tariff': 'tariff',
  '/review': 'review',
  '/w': 'worker',
  '/c': 'client',
  // Tingimused, Privaatsus, Andmetöötlus, Kontakt: the Estonian address and its English alias
  ...Object.fromEntries(LEGAL_DOC_IDS.flatMap((doc) => [[LEGAL_PATHS[doc], doc], [LEGAL_ALIASES[doc], doc]])),
}

/** Which title a path gets; unknown paths are the «not found» page. */
export function titleKeyFor(pathname: string): PageTitleKey {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  const exact = EXACT[path]
  if (exact) return exact
  const project = /^\/project\/[^/]+(?:\/([a-z]+))?$/.exec(path)
  if (project) {
    const tab = project[1] as PageTitleKey | undefined
    if (!tab) return 'overview'
    if (PROJECT_TABS.has(tab)) return tab
  }
  return 'notFound'
}

/** «Etapid · BuildProof»; the landing title is used as it is. */
export function pageTitle(key: PageTitleKey, name: string): string {
  if (key === 'landing') return name
  const page = name.trim()
  return page ? `${page} · BuildProof` : 'BuildProof'
}
