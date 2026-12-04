import { createHash, randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

export type ApiRequest = { method?: string; headers: Record<string, string | string[] | undefined>; body?: unknown; query?: Record<string, string | string[] | undefined> }
export type ApiResponse = { status(code: number): ApiResponse; json(body: unknown): void }
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function bearer(req: ApiRequest) {
  const value = req.headers.authorization
  const header = Array.isArray(value) ? value[0] : value
  return header?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null
}

export function linkToken() { return randomBytes(32).toString('base64url') }
export function tokenHash(value: string) { return createHash('sha256').update(value).digest('hex') }

export function clients() {
  const url = process.env.SUPABASE_URL
  const anon = process.env.SUPABASE_ANON_KEY
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anon || !service) throw new Error('server_misconfigured')
  return {
    caller(token: string) { return createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } }) },
    admin: createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } }),
  }
}

export async function owner(req: ApiRequest) {
  const token = bearer(req)
  if (!token) return { error: 'unauthorized' as const }
  const { caller, admin } = clients()
  const { data, error } = await caller(token).auth.getUser(token)
  if (error || !data.user) return { error: 'unauthorized' as const }
  const { data: profile, error: profileError } = await caller(token).from('profiles')
    .select('id,company_id,role').eq('id', data.user.id).maybeSingle()
  if (profileError || !profile || profile.role !== 'gc' || !profile.company_id) return { error: 'forbidden' as const }
  return { admin, user: data.user, companyId: profile.company_id }
}

export function publicError(error: { message?: string } | null | undefined) {
  const message = error?.message ?? ''
  const known = ['invalid_worker_link','invalid_client_link','stage_not_found','invalid_percent','invalid_photo_count',
    'device_time_required','client_request_id_required','invalid_photo_path','worker_link_rate_limit','worker_link_upload_in_progress',
    'worker_link_upload_not_reserved','company_read_only','storage_limit_exceeded','company_storage_limit_exceeded','company_project_limit_exceeded','active_project_limit','decrease_requires_account_report',
    'worker_link_limit','client_link_limit','invalid_expiry','invalid_display_name','invalid_project',
    'project_paused','project_not_found','export_rate_limit','invalid_upload_size']
  return known.find((code) => message.includes(code)) ?? 'request_failed'
}

## 2026-12-03 — Claude: PR claude/review-project-header-mobile

Full table: `docs/design/test-log-claude.md`, section «PR review-project-header-mobile». `node scripts/run-checks.mjs`, all PASS:
lint 0 warnings / 0 errors · build (fixture) · test 172/172 (2 tests of removed 3D level-mark helpers deleted with them) · check-tokens total=0 · check-contrast pairs=118 failures=0 · check-ru-latin offending=0 · check-overflow routes=40 failures=0, overview-layout failures=0 · check-lang-mix findings=0 · check-link-sheets failures=0 · check-worker-relink failures=0.
Project header at 390 × 844 (local script, 30 loads): main 393 px, 18 open tabs out of view → this branch 159 px worst, 0 out of view.

## 2026-12-03 — Claude: PR claude/review-attention-summary

Full table: `docs/design/test-log-claude.md`, section «PR review-attention-summary». `node scripts/run-checks.mjs`, all PASS:
lint 0 warnings / 0 errors · build (fixture) · test 182/182 · check-tokens total=0 · check-contrast pairs=118 failures=0 · check-ru-latin offending=0 · check-overflow routes=40 failures=0 · check-lang-mix findings=0 · check-link-sheets failures=0 · check-worker-relink failures=0.
Yellow-button audit (local script, 14 screens × 390 / 1440): main 2 screens with 2 yellow buttons (links) → this branch 0.

## 2026-12-03 — Claude: PR claude/review-quick-fixes

Full table: `docs/design/test-log-claude.md`, section «PR review-quick-fixes». `node scripts/run-checks.mjs`, all PASS:
lint 0 warnings / 0 errors · build (fixture) · test 174/174 · check-tokens total=0 · check-contrast pairs=118 failures=0 · check-ru-latin offending=0 · check-overflow routes=40 failures=0 · check-lang-mix findings=0 · check-link-sheets failures=0 · check-worker-relink failures=0.

## Demo accounts per language — 2026-12-03

- `npm test`: passed, 24 files / 174 tests.
- `npm run test:api`: passed, 3 tests.
- `npm run lint`: passed; `check-tokens` reported zero findings.
- `ALLOW_PLACEHOLDERS=1 npm run build`: passed (existing large HouseModel chunk advisory only).
- `npm run check:demo-seeds`: passed RU/ET/EN static alphabet and seed-structure checks, 29 localized strings per locale.
- `node scripts/check-lang-mix.mjs`: passed, 19 routes × 3 locales = 57 loads, zero findings.
- `node --check` on the updated demo seed/screenshot/language-check scripts and `git diff --check`: passed.
- SQL seeds were not applied: no local PostgreSQL/Supabase tools or database connection were used. Seed transactions contain runtime checks for alphabet, forbidden test words, ownership, structure and photo placeholders; clean and already-filled database execution remains to be confirmed in the project's SQL Editor. Photo entries are metadata placeholders, not uploaded image objects.