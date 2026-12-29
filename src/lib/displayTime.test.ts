import { expect, it } from 'vitest'
import type { TFunction } from 'i18next'
import { daysLate, waitingTime } from './displayTime'

it('counts local calendar dates across the spring clock change', () => {
  expect(daysLate('2026-03-28', '2026-03-30')).toBe(2)
  expect(daysLate('2026-03-30', '2026-03-30')).toBe(0)
  expect(daysLate(null)).toBe(0)
})
it('switches to complete days exactly at 24 hours', () => {
  const t = ((key: string, options: {count: number}) => [key, options.count]) as unknown as TFunction
  const wait = (h: number) => waitingTime(t, new Date(0).toISOString(), h * 3600000)
  expect(wait(23.99)).toEqual(['review.waiting', 23])
  expect(wait(24)).toEqual(['review.waitDays', 1])
  expect(wait(96)).toEqual(['review.waitDays', 4])
})
