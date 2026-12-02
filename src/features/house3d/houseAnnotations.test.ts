import { describe, expect, it } from 'vitest'
import { HOUSE } from './houseGeometry'
import { LEVELS, levelLabel, mmLabel } from './houseAnnotations'

describe('drawing annotations', () => {
  it('formats levels and millimetres as on a drawing', () => {
    expect(levelLabel(0)).toBe('+0.00')
    expect(levelLabel(2.8)).toBe('+2.80')
    expect(levelLabel(-0.4)).toBe('−0.40')
    expect(levelLabel(2.8, ',')).toBe('+2,80')
    expect(mmLabel(HOUSE.width)).toBe('10 000')
  })
  it('takes the levels from the model geometry: floor, slab, eave, ridge', () => {
    expect(LEVELS.map(level => level.y)).toEqual([0, HOUSE.floorHeight, HOUSE.wallHeight, HOUSE.wallHeight + HOUSE.roofRise])
  })
})
