import { describe, expect, it } from 'vitest'
import { billingDays, PRICING, monthlyPriceEur, priceTable, proratedPriceEur } from './pricing'

describe('pricing', () => {
  it('charges per object up to the cap', () => {
    expect(monthlyPriceEur(0)).toBe(0)
    expect(monthlyPriceEur(1)).toBe(29)
    expect(monthlyPriceEur(3)).toBe(87)
    expect(monthlyPriceEur(4)).toBe(PRICING.capEur)
    expect(monthlyPriceEur(10)).toBe(99)
  })

  it.each([
    ['2026-01-31T22:00:00Z', 28, 21.75],
    ['2028-02-01T04:30:00Z', 29, 21],
    ['2026-03-31T21:00:00Z', 30, 20.30],
    ['2026-12-01T12:00:00Z', 31, 19.65],
  ] as const)('uses the Tallinn calendar at %s', (date, days, partial) => {
    const n = billingDays(new Date(date))
    expect(n).toBe(days)
    expect(proratedPriceEur(n, n)).toBe(29)
    expect(+proratedPriceEur(21, n).toFixed(2)).toBe(partial)
    expect(proratedPriceEur(0, n)).toBe(0)
    expect(proratedPriceEur(31, n)).toBe(29)
  })

  it('builds the static table with the capped last row', () => {
    expect(priceTable()).toEqual([
      { objects: 1, capped: false, eur: 29 },
      { objects: 2, capped: false, eur: 58 },
      { objects: 3, capped: false, eur: 87 },
      { objects: 4, capped: true, eur: 99 },
    ])
  })
})
