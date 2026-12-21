import { describe, expect, it } from 'vitest'
import { buttonClass } from './buttonClass'

describe('buttonClass (QA 02-8, R1-40: secondary buttons on phone pages in the sun)', () => {
  it('a touch secondary button gets the strong edge (≥ 3:1), only that one edge class', () => {
    const cls = buttonClass({ variant: 'secondary', touch: true }).split(' ')
    expect(cls).toContain('border-line-strong')
    expect(cls).not.toContain('border-line')
  })
  it('desktop secondary buttons keep the quiet edge', () => {
    const cls = buttonClass({ variant: 'secondary' }).split(' ')
    expect(cls).toContain('border-line')
    expect(cls).not.toContain('border-line-strong')
  })
})
