/** Small formatting helpers shared across pages. All output follows the UI language. */

import i18n, { intlTag } from '../i18n'
import { accountErrorKey, accountErrorOf } from './accountErrors'

// Intl formatters are relatively costly to build; cache one per locale + options.
const formatterCache = new Map<string, Intl.DateTimeFormat>()

function dateTimeFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const tag = intlTag()
  const key = `${tag}|${JSON.stringify(options)}`
  let fmt = formatterCache.get(key)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(tag, options)
    formatterCache.set(key, fmt)
  }
  return fmt
}

const DATE_OPTS: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' }
const TIME_OPTS: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/**
 * English has no day-first convention everybody shares (02/12 reads as 12 Feb in the US):
 * the month is written as a word there («2 Dec 2026»). ET / RU keep dd.MM.yyyy.
 */
const EN_DATE_OPTS: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
const EN_DAY_MONTH_OPTS: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
const english = () => intlTag().startsWith('en')

/** Short date in the UI locale: 23.08.2026 (ET / RU), 23 Aug 2026 (EN). Returns '—' for empty. */
export function formatDate(iso: string | null | undefined): string {
  const d = parse(iso)
  return d ? dateTimeFormat(english() ? EN_DATE_OPTS : DATE_OPTS).format(d) : i18n.t('common.notSet')
}

/** Day and month only: 23.08 (ET / RU), 23 Aug (EN). */
export function formatDayMonth(iso: string | Date): string {
  const d = iso instanceof Date ? iso : parse(iso)
  return d ? dateTimeFormat(english() ? EN_DAY_MONTH_OPTS : { day: '2-digit', month: '2-digit' }).format(d) : '—'
}

/**
 * Timestamp for a "last updated" label: "today at 14:32" for today, otherwise
 * "23.08 kell 14:32" / "23 Aug at 14:32" (the year only when it differs from the current one).
 */
export function formatDateTimeSmart(iso: string | null | undefined): string {
  const d = parse(iso)
  if (!d) return i18n.t('common.notSet')

  const now = new Date()
  const time = dateTimeFormat(TIME_OPTS).format(d)
  if (isSameDay(d, now)) return i18n.t('time.todayAt', { time })

  // the same date form as formatDate / formatDayMonth on the same card: 27.11 (ET / RU), 27 Nov (EN)
  const sameYear = d.getFullYear() === now.getFullYear()
  const date = english()
    ? dateTimeFormat(sameYear ? EN_DAY_MONTH_OPTS : EN_DATE_OPTS).format(d)
    : sameYear ? formatDayMonth(d) : dateTimeFormat(DATE_OPTS).format(d)
  return i18n.t('time.dateAt', { date, time })
}

export type FreshnessLevel = 'fresh' | 'stale' | 'old'

export interface Freshness {
  /** fresh → green dot, stale → yellow dot, old → red dot. */
  level: FreshnessLevel
  label: string
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * "Last updated" freshness for the project overview:
 * - within 24h   → fresh ("today, 14:32" / "yesterday, 14:32")
 * - 1–7 days     → stale ("3 days ago")
 * - > 7 days     → old   ("not updated for 8 days")
 * - null/invalid → old   ("not updated yet")
 */
export function getUpdateFreshness(iso: string | null | undefined): Freshness {
  const d = parse(iso)
  if (!d) return { level: 'old', label: i18n.t('freshness.never') }

  const now = new Date()
  const diffMs = now.getTime() - d.getTime()

  if (diffMs < DAY_MS) {
    const time = dateTimeFormat(TIME_OPTS).format(d)
    const key = isSameDay(d, now) ? 'freshness.today' : 'freshness.yesterday'
    return { level: 'fresh', label: i18n.t(key, { time }) }
  }

  const count = Math.floor(diffMs / DAY_MS)
  if (count <= 7) return { level: 'stale', label: i18n.t('freshness.daysAgo', { count }) }
  return { level: 'old', label: i18n.t('freshness.notUpdatedDays', { count }) }
}

/**
 * Turn an unknown thrown value into a user-facing message. Account answers
 * (trial over, object completed / paused, object limit) are said in words,
 * never as a raw server code (persona audit 1.5).
 */
export function toErrorMessage(err: unknown): string {
  const code = accountErrorOf(err)
  if (code) return i18n.t(accountErrorKey(code))
  if (err instanceof Error) return err.message
  if (typeof err === 'string') return err
  return i18n.t('common.unexpectedError')
}
