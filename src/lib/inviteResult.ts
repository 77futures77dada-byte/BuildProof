/**
 * What POST /api/invite answered, as an i18n key for the «Люди» screen.
 * «Sent» is claimed only for 201 with a user id: the server answers so only
 * after Supabase Auth accepted the letter. Codes: api/invite.ts.
 */
export interface InviteResult {
  key: string
  sent: boolean
  /** The e-mail way is stuck, so a worker can be invited by a link instead. */
  offerLink: boolean
}

const refused = (key: string, offerLink = false): InviteResult => ({ key, sent: false, offerLink })

const BY_CODE: Record<string, InviteResult> = {
  invite_failed: refused('invite.sendFailed', true),
  email_unavailable: refused('invite.emailTaken', true),
  invite_rate_limit: refused('invite.rateLimit', true),
  company_read_only: refused('account.lock.read_only'),
  invalid_email: refused('invite.invalidEmail'),
  invalid_full_name: refused('invite.invalidName'),
  forbidden: refused('invite.forbidden'),
  unauthorized: refused('common.sessionMissing'),
  invite_reservation_failed: refused('invite.notCreated', true),
  invite_setup_failed_user_rolled_back: refused('invite.setupFailed', true),
  invite_setup_rollback_failed: refused('invite.setupStuck', true),
}

/** `status` null = the request got no answer; `body` is the parsed JSON, or null when it was not JSON. */
export function inviteResultOf(status: number | null, body: unknown): InviteResult {
  const answer = (body && typeof body === 'object' ? body : {}) as { error?: unknown; user_id?: unknown }
  if (status === 201 && typeof answer.user_id === 'string') return { key: 'invite.sent', sent: true, offerLink: false }
  if (typeof answer.error === 'string') return Object.hasOwn(BY_CODE, answer.error) ? BY_CODE[answer.error] : refused('invite.failed', true)
  // No answer, a gateway page or a timeout: the letter may or may not have left.
  return refused('invite.noAnswer', true)
}
