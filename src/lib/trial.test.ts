import { describe, expect, it } from 'vitest'
import { trialEnd } from './trial'

describe('trialEnd (R1-24)', () => {
  it('shows 23:59 Tallinn time for the end of day 30, winter (UTC+2)', () => {
    const t = trialEnd('2027-01-19T21:59:00Z', new Date('2027-01-10T10:00:00Z'))
    expect(t).toMatchObject({ date: '19.01.2027', time: '23:59', today: false })
  })
  it('summer time is UTC+3', () => {
    expect(trialEnd('2027-07-01T20:59:00Z')?.time).toBe('23:59')
  })
  it('knows the last day and the hours left', () => {
    const t = trialEnd('2027-01-19T21:59:00Z', new Date('2027-01-19T21:00:00Z'))
    expect(t).toMatchObject({ today: true, hoursLeft: 0 })
  })
  it('no or bad value → null, never a made-up date', () => {
    expect(trialEnd(null)).toBeNull()
    expect(trialEnd('soon')).toBeNull()
  })
})
