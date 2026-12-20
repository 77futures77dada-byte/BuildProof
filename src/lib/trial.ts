/**
 * Trial end as the owner reads it (QA 2027-01 R1-24, owner decision 3): date and
 * time in Estonian time, whatever the phone's zone is. The moment itself comes
 * from the server (`billing_account_status().trial_ends_at`); the owner decided
 * it is 23:59 Europe/Tallinn of day 30 (server side: Codex task C11).
 */
export const TRIAL_ZONE = 'Europe/Tallinn'

export interface TrialEnd {
  /** dd.mm.yyyy */
  date: string
  /** HH:MM, 24 h */
  time: string
  /** Whole hours left (0 when over). */
  hoursLeft: number
  /** Ends on the same Tallinn calendar day as `now`. */
  today: boolean
}

function tallinnParts(d: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TRIAL_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d)
  return Object.fromEntries(parts.map((p) => [p.type, p.value]))
}

/** null when the server gave no (valid) end. */
export function trialEnd(iso: string | null | undefined, now: Date = new Date()): TrialEnd | null {
  if (!iso) return null
  const end = new Date(iso)
  if (Number.isNaN(end.getTime())) return null
  const e = tallinnParts(end)
  const n = tallinnParts(now)
  return {
    date: `${e.day}.${e.month}.${e.year}`,
    time: `${e.hour}:${e.minute}`,
    hoursLeft: Math.max(0, Math.floor((end.getTime() - now.getTime()) / 3600e3)),
    today: e.day === n.day && e.month === n.month && e.year === n.year,
  }
}
