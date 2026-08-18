import { describe, it, expect, beforeEach } from 'vitest'
import {
  setTimetable,
  setTimetableOverrides,
  setHolidays,
  getScheduleForDate,
} from '../store'

const baseRows = [
  {
    id: 'mon-morning',
    base_id: 'mon-morning-base',
    day_of_week: 'Monday',
    subject_name: 'Math',
    subject_code: 'M101',
    teacher_name: 'Prof. A',
    room_number: '101',
    start_time: '09:00',
    end_time: '10:00',
    batch: 'ALL',
    lecture_count: 1,
    effective_from: '',
    effective_until: '',
  },
]

const baseMonday = '2026-08-03'

function clearStores() {
  localStorage.clear()
}

describe('getScheduleForDate', () => {
  beforeEach(() => {
    clearStores()
    setTimetable(baseRows)
  })

  it('returns base recurring slot', () => {
    const { slots, holiday } = getScheduleForDate(baseMonday)
    expect(holiday).toBeNull()
    expect(slots).toHaveLength(1)
    expect(slots[0].subject_name).toBe('Math')
  })

  it('hides slots on academic break holidays', () => {
    setHolidays([{ date: baseMonday, title: 'Holiday', is_academic_break: true }])
    const { slots, holiday } = getScheduleForDate(baseMonday)
    expect(holiday).not.toBeNull()
    expect(slots).toHaveLength(0)
  })

  it('applies effective_from date range', () => {
    const updated = [
      ...baseRows,
      {
        id: 'mon-morning-v2',
        base_id: 'mon-morning-base',
        day_of_week: 'Monday',
        subject_name: 'Advanced Math',
        subject_code: 'M201',
        teacher_name: 'Prof. B',
        room_number: '202',
        start_time: '09:00',
        end_time: '10:00',
        batch: 'ALL',
        lecture_count: 1,
        effective_from: '2026-08-10',
        effective_until: '',
      },
    ]
    setTimetable(updated)

    const before = getScheduleForDate('2026-08-03')
    expect(before.slots[0].subject_name).toBe('Math')

    const after = getScheduleForDate('2026-08-10')
    expect(after.slots[0].subject_name).toBe('Advanced Math')
  })

  it('applies CANCEL override for a single date', () => {
    setTimetableOverrides([
      { date: baseMonday, timetable_id: 'mon-morning', action: 'CANCEL' },
    ])
    const { slots } = getScheduleForDate(baseMonday)
    expect(slots).toHaveLength(0)
  })

  it('applies EXTRA override for a single date', () => {
    setTimetableOverrides([
      {
        date: baseMonday,
        timetable_id: 'extra-1',
        action: 'EXTRA',
        subject_name: 'Lab',
        start_time: '14:00',
        end_time: '16:00',
        batch: 'ALL',
      },
    ])
    const { slots } = getScheduleForDate(baseMonday)
    expect(slots).toHaveLength(2)
    expect(slots.some((s) => s.subject_name === 'Lab')).toBe(true)
  })

  it('applies RESCHEDULE override for a single date', () => {
    setTimetableOverrides([
      {
        date: baseMonday,
        timetable_id: 'mon-morning',
        action: 'RESCHEDULE',
        subject_name: 'Math (Rescheduled)',
        start_time: '11:00',
        end_time: '12:00',
        batch: 'ALL',
      },
    ])
    const { slots } = getScheduleForDate(baseMonday)
    expect(slots).toHaveLength(1)
    expect(slots[0].subject_name).toBe('Math (Rescheduled)')
    expect(slots[0].start_time).toBe('11:00')
  })
})
