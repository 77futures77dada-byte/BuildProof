import type { TFunction } from 'i18next'
import { isoDay } from './attention'

/** Plain local dates subtracted as UTC midnights so DST cannot change a day count. */
export function daysLate(due?: string | null, today = isoDay(new Date())) {
  if (!due) return 0
  const difference = Date.parse(today) - Date.parse(due.slice(0, 10))
  return Number.isFinite(difference) ? Math.max(0, Math.floor(difference / 86400000)) : 0
}

export function waitingTime(t: TFunction, created: string, now: number) {
  const hours = Math.max(1, Math.floor((now - Date.parse(created)) / 3600000))
  return hours < 24 ? t('review.waiting', { count: hours }) : t('review.waitDays', { count: Math.floor(hours / 24) })
}
