import { describe, it, expect } from 'vitest'
import { currentMonth, examples, featured, invoice, makeBlock, revise, summary, visibleToClient } from './model'

describe('Astra 2 fixtures', () => {
  it('creates a unique work item per location and keeps the roof on top', () => {
    for (let n = 4; n <= 9; n++) for (let s = 1; s <= 3; s++) {
      const b = makeBlock('test', n, s)
      expect(new Set(b.jobs.map(j => j.id)).size).toBe((n * 5 + 1) * s)
      expect(b.jobs.filter(j => j.trade === 'roof').every(j => j.floor === n)).toBe(true)
    }
    expect(() => makeBlock('test', 7, 4)).toThrow()
  })
  it('keeps the unreviewed 75% out of published progress and all hidden trades out of the client list', () => {
    const b = examples[0]
    const job = b.jobs.find(j => j.id === featured)!
    expect([job.percent, job.accepted]).toEqual([75, 40])
    expect(visibleToClient(b)).not.toContain(job)
    expect(visibleToClient(b).every(j => j.status === 'confirmed' && j.trade !== 'services')).toBe(true)
    const updated = revise(b, { ...job, accepted: job.percent, status: 'confirmed' })
    expect(visibleToClient(updated)[0].id).toBe(featured)
    const later = revise(updated, { ...job, accepted: 75, percent: 100, status: 'work' })
    expect(visibleToClient(later)[0].percent).toBe(75)
    expect(summary([job])).toBe(40)
    expect(summary([job], true)).toBe(75)
    expect(summary([])).toBe(0)
  })
  it('uses the Tallinn calendar, including leap years, and caps each active day', () => {
    expect(currentMonth(new Date('2024-01-31T23:00:00Z')).days).toBe(29)
    for (const n of [28, 29, 30, 31]) {
      expect(invoice(1, n, n)).toBe(29)
      expect(invoice(4, n, n)).toBe(99)
    }
    expect(invoice(4, 10, 31)).toBe(31.94)
    expect(invoice(1, 21, 31)).toBe(19.65)
    expect(invoice(10, 0, 31)).toBe(0)
  })
})
