import { describe, it, expect } from 'vitest'
import { currentMonth, examples, featured, invoice, revise, visibleToClient } from '../concept2/model'
import { confirm, reportFrom } from './reports'

describe('v3 calendar examples, before VAT', () => {
  it.each([[2026, 2, 28, 21.75], [2028, 2, 29, 21], [2026, 4, 30, 20.30], [2026, 12, 31, 19.65]])(
    '%i-%i uses %i days', (year, month, days, partial) => {
      expect(currentMonth(new Date(Date.UTC(year, month - 1, 15))).days).toBe(days)
      expect(invoice(1, 21, days)).toBe(partial)
      expect(invoice(10, days, days)).toBe(99)
      expect(invoice(1, days, days)).toBe(29)
      expect(invoice(4, 0, days)).toBe(0)
    })
})

describe('v3 report handover', () => {
  const site = examples[0]
  const windows = site.jobs.find(j => j.id === featured)!
  it('keeps the previous pending report for comparison without publishing either photo', () => {
    const changed = reportFrom(windows, 50, 'local')
    expect(changed.prior?.percent).toBe(75)
    expect(changed.accepted).toBe(40)
    expect(changed.status).toBe('pending')
    const block = revise(site, changed)
    expect(visibleToClient(block).some(j => j.id === featured)).toBe(false)
    const published = visibleToClient(revise(block, confirm(changed))).find(j => j.id === featured)
    expect(published).toMatchObject({ accepted: 50, localURL: 'local' })
    expect(published).not.toHaveProperty('prior')
  })
  it('keeps a small change internal until reviewed and preserves the last published value', () => {
    const block = revise(site, confirm(windows))
    const small = reportFrom(confirm(windows),100,'other')
    expect(small.status).toBe('work')
    const live = revise(block,small)
    expect(visibleToClient(live).find(j => j.id === featured)?.accepted).toBe(75)
    expect(visibleToClient(revise(live, confirm(small))).find(j => j.id === featured)?.accepted).toBe(100)
  })
  it('does not open a private trade when the foreman confirms it', () => {
    const system = site.jobs.find(j => j.id === 'A-4-services')!
    const entry = reportFrom(system,75,'sample')
    expect(entry.status).toBe('pending')
    expect(visibleToClient(revise(site,confirm(entry))).some(j=>j.trade==='services')).toBe(false)
  })
})
