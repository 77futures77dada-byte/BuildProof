/**
 * Link tokens for the public pages `/w` (worker) and `/c` (client).
 *
 * The token arrives only in the URL fragment `#t=<token>` (the fragment never
 * reaches the server or its logs). It is stored on this device so the page
 * opens again tomorrow or from a bookmark, and the fragment is wiped from the
 * address bar right away. The token is never logged or shown.
 *
 * A phone keeps several links (a worker on two objects, or for two firms).
 * Each link has its own device-local id; drafts are owned by that id, so a
 * draft made on object 1 is only ever sent with object 1's token (persona
 * audit 5.3). The page shows the last opened link; the others can be switched to.
 */
export type LinkKind = 'worker' | 'client'

export interface LinkSession {
  token: string
  /** Random id of this link on this device; owns the drafts in IndexedDB. Not the token. */
  localId: string
}

/** One link remembered on this device. `token` is null after the link stopped working (forgotten). */
export interface StoredLink {
  localId: string
  token: string | null
  /** Object of the link, known after the first successful load. */
  projectId: string | null
  projectName: string | null
  /** Worker name of the link (server `worker_name`), to never hand one person's drafts to another's link. */
  workerName: string | null
  /** When the link stops working (server `expires_at`, ISO), known after a successful load. Tells «expired» from «revoked». */
  expiresAt: string | null
  /** Last time this link was opened on this device (ms). */
  usedAt: number
}

interface Stored {
  current: string | null
  links: StoredLink[]
}

const KEYS: Record<LinkKind, string> = { worker: 'bp-link-worker', client: 'bp-link-client' }
/** API tokens are 32 random bytes, URL-safe base64 (43 chars); the API accepts 32–128. */
const TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/
/** Links kept per kind; the oldest dead ones go first. */
const MAX_LINKS = 20

/** Token from a location hash like `#t=abc`, or null. */
export function tokenFromHash(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (!raw) return null
  const t = new URLSearchParams(raw).get('t')
  return t && TOKEN_RE.test(t) ? t : null
}

/** Hash without the `t` parameter (other parameters kept). */
export function hashWithoutToken(hash: string): string {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  const params = new URLSearchParams(raw)
  params.delete('t')
  const rest = params.toString()
  return rest ? `#${rest}` : ''
}

/** Draft owners of link pages start with this, so the signed-in app can tell them apart. */
export const LINK_OWNER_PREFIX = 'link:'

function newLocalId(): string {
  // typeof, not `in`: a browser may list randomUUID but not have it (QA 2027-01 R1-36)
  const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`
  return `${LINK_OWNER_PREFIX}${id}`
}

const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
const tok = (v: unknown) => (typeof v === 'string' && TOKEN_RE.test(v) ? v : null)

/** Stored value; also reads the old one-link format `{ token, localId }`. */
function parse(raw: string | null): Stored {
  const empty: Stored = { current: null, links: [] }
  if (!raw) return empty
  try {
    const v = JSON.parse(raw) as { token?: unknown; localId?: unknown; current?: unknown; links?: unknown }
    if (Array.isArray(v.links)) {
      const links = v.links.flatMap((l: Record<string, unknown>) => {
        const localId = str(l?.localId)
        return localId ? [{
          localId, token: tok(l.token), projectId: str(l.projectId), projectName: str(l.projectName), workerName: str(l.workerName),
          expiresAt: str(l.expiresAt), usedAt: typeof l.usedAt === 'number' ? l.usedAt : 0,
        }] : []
      })
      return { current: str(v.current), links }
    }
    const localId = str(v.localId)
    if (!localId) return empty
    return { current: localId, links: [{ localId, token: tok(v.token), projectId: null, projectName: null, workerName: null, expiresAt: null, usedAt: 0 }] }
  } catch {
    return empty
  }
}

export interface SessionStorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

function read(kind: LinkKind, storage: SessionStorageLike | null): Stored {
  try { return parse(storage?.getItem(KEYS[kind]) ?? null) } catch { return { current: null, links: [] } }
}

function write(kind: LinkKind, storage: SessionStorageLike | null, value: Stored): void {
  // Only forgotten (dead) links are dropped over the limit: a live link keeps its token and drafts.
  const live = value.links.filter((l) => l.token)
  const dead = value.links.filter((l) => !l.token).sort((a, b) => b.usedAt - a.usedAt)
  const links = [...live, ...dead.slice(0, Math.max(0, MAX_LINKS - live.length))]
  try { storage?.setItem(KEYS[kind], JSON.stringify({ current: value.current, links })) } catch { /* private mode: works for this visit */ }
}

const asSession = (l: StoredLink | undefined): LinkSession | null => (l?.token ? { token: l.token, localId: l.localId } : null)

/**
 * Resolve the session for a link page. A token in the fragment wins: a known
 * token reopens its own link, a new one is added next to the others (it never
 * replaces them). Without a fragment the last opened live link is used.
 * Pure apart from `storage`.
 */
export function resolveLinkSession(kind: LinkKind, hash: string, storage: SessionStorageLike | null, now = Date.now()): LinkSession | null {
  const fromHash = tokenFromHash(hash)
  const stored = read(kind, storage)
  if (!fromHash) return asSession(lastLiveLink(stored))
  let link = stored.links.find((l) => l.token === fromHash)
  if (!link) {
    link = { localId: newLocalId(), token: fromHash, projectId: null, projectName: null, workerName: null, expiresAt: null, usedAt: now }
    stored.links.push(link)
  }
  link.usedAt = now
  stored.current = link.localId
  write(kind, storage, stored)
  return asSession(link)
}

/** Without a token in the fragment: the link opened last, else the most recently used live one. */
function lastLiveLink(stored: Stored): StoredLink | undefined {
  const current = stored.links.find((l) => l.localId === stored.current && l.token)
  return current ?? [...stored.links].filter((l) => l.token).sort((a, b) => b.usedAt - a.usedAt)[0]
}

/**
 * The token the link page is about to use, read without changing anything (no storage write, the
 * address bar untouched): main.tsx starts the first request with it before the page loads.
 */
export function peekLinkToken(kind: LinkKind, storage: SessionStorageLike | null = browserStorage()): string | null {
  if (typeof window === 'undefined') return null
  const hash = (window as Window & { __bpLinkHash?: string }).__bpLinkHash ?? window.location.hash
  return tokenFromHash(hash) ?? lastLiveLink(read(kind, storage))?.token ?? null
}

function browserStorage(): SessionStorageLike | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}

/** Read the link session for the current page and wipe the token from the address bar. */
export function takeLinkSession(kind: LinkKind): LinkSession | null {
  if (typeof window === 'undefined') return null
  const { pathname, search } = window.location
  // index.html already moved a `#t=` fragment into memory before the first paint (no token flash)
  const early = (window as Window & { __bpLinkHash?: string }).__bpLinkHash
  const hash = early ?? window.location.hash
  if (early !== undefined) delete (window as Window & { __bpLinkHash?: string }).__bpLinkHash
  const session = resolveLinkSession(kind, hash, browserStorage())
  if (tokenFromHash(hash) !== null || /(^#|&)t=/.test(hash)) {
    try { window.history.replaceState(window.history.state, '', `${pathname}${search}${hashWithoutToken(hash)}`) } catch { /* ignore */ }
  }
  return session
}

/**
 * Forget the token of one link on this device (revoked / expired link: never
 * keep a dead credential). The link's local id and object stay, so its drafts
 * are not orphaned: a new link to the same object takes them over.
 */
export function forgetLinkToken(kind: LinkKind, localId: string, storage: SessionStorageLike | null = browserStorage()): void {
  const stored = read(kind, storage)
  const link = stored.links.find((l) => l.localId === localId)
  if (!link) return
  link.token = null
  write(kind, storage, stored)
}

/** Remember which object (and whose link) a link opens: the list of other objects, and safe draft hand-over. */
export function rememberLinkProject(
  kind: LinkKind, localId: string, projectId: string, projectName: string | null, workerName: string | null = null,
  storage: SessionStorageLike | null = browserStorage(),
): void {
  const stored = read(kind, storage)
  const link = stored.links.find((l) => l.localId === localId)
  if (!link || (link.projectId === projectId && link.projectName === projectName && link.workerName === workerName)) return
  link.projectId = projectId
  link.projectName = projectName
  link.workerName = workerName
  write(kind, storage, stored)
}

/** Remember when a link stops working (server `expires_at`), so a dead link can later say «expired» rather than «revoked». */
export function rememberLinkExpiry(kind: LinkKind, localId: string, expiresAt: string | null, storage: SessionStorageLike | null = browserStorage()): void {
  const stored = read(kind, storage)
  const link = stored.links.find((l) => l.localId === localId)
  if (!link || link.expiresAt === expiresAt) return
  link.expiresAt = expiresAt
  write(kind, storage, stored)
}

/** Why a link stopped working, as far as this phone can tell. */
export type DeadLinkReason = 'expired' | 'revoked' | 'not_found'

/** Explicit API codes, if the API ever tells the cases apart (today it answers `invalid_worker_link` for all three). */
const DEAD_CODES: Record<string, DeadLinkReason> = {
  worker_link_expired: 'expired', link_expired: 'expired',
  worker_link_revoked: 'revoked', link_revoked: 'revoked',
  worker_link_not_found: 'not_found', link_not_found: 'not_found',
}

/** API codes that mean «this link no longer works». */
export function isDeadLinkCode(code: string | null | undefined): boolean {
  return code === 'invalid_worker_link' || (!!code && code in DEAD_CODES)
}

/**
 * The reason for a dead link. An explicit API code wins. Otherwise, from what
 * this phone remembered: a link that never opened is «not found»; one past its
 * remembered `expires_at` is «expired»; one that worked and is not past its end
 * was revoked by the owner.
 */
export function deadLinkReason(code: string | null, link: Pick<StoredLink, 'projectId' | 'expiresAt'> | null, now = Date.now()): DeadLinkReason {
  if (code && code in DEAD_CODES) return DEAD_CODES[code]
  if (!link?.projectId) return 'not_found'
  const end = link.expiresAt ? Date.parse(link.expiresAt) : NaN
  if (Number.isFinite(end) && end <= now) return 'expired'
  return 'revoked'
}

/**
 * Other links on this phone that still hold a token for object `projectId` and
 * own unsent drafts of it. When a new link of that object opens, each of them is
 * asked once whether it still works: a dead one is forgotten, so its photos move
 * to the new link instead of waiting for a link that will never work again.
 */
export function linksToProbe(links: StoredLink[], draftOwners: string[], current: { localId: string; projectId: string }): StoredLink[] {
  const owners = new Set(draftOwners)
  return links.filter((l) => l.token && l.localId !== current.localId && l.projectId === current.projectId && owners.has(l.localId))
}

/** Every link remembered on this device, live ones first, most recent first. */
export function storedLinks(kind: LinkKind, storage: SessionStorageLike | null = browserStorage()): StoredLink[] {
  return read(kind, storage).links.sort((a, b) => Number(!!b.token) - Number(!!a.token) || b.usedAt - a.usedAt)
}

/** Open another remembered live link on this device. */
export function switchLink(kind: LinkKind, localId: string, storage: SessionStorageLike | null = browserStorage(), now = Date.now()): LinkSession | null {
  const stored = read(kind, storage)
  const link = stored.links.find((l) => l.localId === localId && l.token)
  if (!link) return null
  link.usedAt = now
  stored.current = link.localId
  write(kind, storage, stored)
  return asSession(link)
}

/**
 * Who owns a draft of object `projectId` on this phone. A draft stays with its
 * own link while that link is live and opens the same object; otherwise (dead
 * link, unknown owner, or a pre-v2 link that mixed objects) the live link of the
 * draft's object adopts it. Returns the owner the draft should have.
 */
export function draftOwnerFor(
  draftOwner: string, draftProjectId: string, links: StoredLink[], current: { localId: string; projectId: string; workerName: string | null },
): string {
  if (draftProjectId !== current.projectId) return draftOwner
  if (draftOwner === current.localId) return draftOwner
  const own = links.find((l) => l.localId === draftOwner)
  if (own?.token && own.projectId === draftProjectId) return draftOwner
  // A shared phone: another person's link must not take this person's report (it would go under their name).
  if (own?.workerName && own.workerName !== current.workerName) return draftOwner
  return current.localId
}
