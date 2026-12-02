/**
 * Server error codes the app explains in words (RPC message, API `error`):
 * trial over, object completed / paused, active-object limit. No Supabase
 * import here: lib/format (used by the public link pages) relies on it.
 */
export const ACCOUNT_ERRORS = ['company_read_only', 'project_completed', 'project_paused', 'active_project_limit'] as const
export type AccountError = (typeof ACCOUNT_ERRORS)[number]

/** Known account code inside any thrown value or message, else null. */
export function accountErrorOf(err: unknown): AccountError | null {
  const e = err as { message?: unknown; code?: unknown; details?: unknown } | null
  const msg = typeof err === 'string' ? err : [e?.message, e?.code, e?.details].filter((x) => typeof x === 'string').join(' ')
  return ACCOUNT_ERRORS.find((c) => msg.includes(c)) ?? null
}

/** i18n key for an account error shown to a signed-in person. */
export function accountErrorKey(code: AccountError): string {
  return `account.error.${code}`
}
