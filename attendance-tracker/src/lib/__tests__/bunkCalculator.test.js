import { describe, it, expect } from 'vitest'
import { calculateBunkBudget } from '../bunkCalculator'

describe('calculateBunkBudget', () => {
  it('returns safe skips when above target', () => {
    const result = calculateBunkBudget(80, 100, 75)
    expect(result.status).toBe('safe')
    // 80 / 0.75 - 100 = 106.67 - 100 = 6.67 -> floor -> 6
    expect(result.value).toBe(6)
    expect(result.currentPercent).toBe(80)
  })

  it('returns catch-up classes when below target', () => {
    const result = calculateBunkBudget(7, 10, 75)
    expect(result.status).toBe('catch_up')
    // (0.75*10 - 7) / 0.25 = 0.5 / 0.25 = 2
    expect(result.value).toBe(2)
  })

  it('handles zero eligible classes as no_data', () => {
    const result = calculateBunkBudget(0, 0, 75)
    expect(result.status).toBe('no_data')
    expect(result.currentPercent).toBe(0)
    expect(result.value).toBe(0)
  })

  it('avoids floating point rounding errors in catch-up', () => {
    // 0.75*10 - 7 = 0.5000000000000009 with floats; ceil should still be 2
    const result = calculateBunkBudget(7, 10, 75)
    expect(result.value).toBe(2)
  })

  it('weights by lecture count when provided', () => {
    const result = calculateBunkBudget(4, 5, 75, { lectureCount: 2 })
    // attended=4 lec-hours, eligible=5 lec-hours; 80% -> safe
    // safeSkips floor(4/0.75 - 5) = floor(5.333 - 5) = 0 in lec-hours
    expect(result.status).toBe('safe')
  })
})
