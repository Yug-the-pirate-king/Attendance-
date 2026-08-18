import { describe, it, expect } from 'vitest'
import { toISODate, parseDateInput, formatTimeRange, computeLectureCount } from '../helpers'

describe('toISODate', () => {
  it('formats a local date as yyyy-MM-dd', () => {
    const date = new Date(2026, 7, 3) // August 3, 2026 local
    expect(toISODate(date)).toBe('2026-08-03')
  })

  it('does not shift dates near midnight', () => {
    const date = new Date(2026, 7, 3, 23, 59)
    expect(toISODate(date)).toBe('2026-08-03')
  })
})

describe('parseDateInput', () => {
  it('parses yyyy-MM-dd as local calendar date', () => {
    const parsed = parseDateInput('2026-08-03')
    expect(parsed.getFullYear()).toBe(2026)
    expect(parsed.getMonth()).toBe(7)
    expect(parsed.getDate()).toBe(3)
  })

  it('returns today for empty input', () => {
    const today = new Date()
    const parsed = parseDateInput('')
    expect(parsed.getFullYear()).toBe(today.getFullYear())
    expect(parsed.getMonth()).toBe(today.getMonth())
    expect(parsed.getDate()).toBe(today.getDate())
  })
})

describe('formatTimeRange', () => {
  it('returns empty string for missing values', () => {
    expect(formatTimeRange('', '10:00')).toBe('')
    expect(formatTimeRange('09:00', '')).toBe('')
  })

  it('formats padded time strings', () => {
    expect(formatTimeRange('09:00', '10:00')).toBe('09:00 - 10:00')
  })

  it('formats non-padded time strings cleanly', () => {
    expect(formatTimeRange('9:00', '10:00')).toBe('09:00 - 10:00')
  })
})

describe('computeLectureCount', () => {
  it('computes duration for normal slots', () => {
    expect(computeLectureCount('09:00', '10:00')).toBe(1)
    expect(computeLectureCount('08:00', '10:00')).toBe(2)
  })

  it('handles overnight slots', () => {
    expect(computeLectureCount('23:00', '01:00')).toBe(2)
  })

  it('returns 0 for invalid or empty times', () => {
    expect(computeLectureCount('', '10:00')).toBe(0)
    expect(computeLectureCount('09:00', '09:00')).toBe(0)
  })

  it('handles backward time ranges as overnight wrap', () => {
    // 10:00 -> 09:00 is interpreted as spanning midnight, giving 23 hours.
    expect(computeLectureCount('10:00', '09:00')).toBe(23)
  })
})
