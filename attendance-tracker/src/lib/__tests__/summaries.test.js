import { describe, it, expect, beforeEach } from 'vitest'
import { calculateStats, setTimetable, markAttendance, setSummaries, getSummaries, addSummary, removeSummary } from '../store'

function clearStores() {
  localStorage.clear()
}

const mathSlot = {
  id: 'math-mon',
  base_id: 'math-mon-base',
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
}

const physicsSlot = {
  id: 'phy-tue',
  base_id: 'phy-tue-base',
  day_of_week: 'Tuesday',
  subject_name: 'Physics',
  subject_code: 'P201',
  teacher_name: 'Prof. B',
  room_number: '202',
  start_time: '10:00',
  end_time: '11:00',
  batch: 'ALL',
  lecture_count: 1,
  effective_from: '',
  effective_until: '',
}

describe('attendance_summaries storage', () => {
  beforeEach(() => {
    clearStores()
  })

  it('stores and retrieves summaries', () => {
    const summary = {
      start_date: '2026-08-01',
      end_date: '2026-08-15',
      subject_name: 'Math',
      subject_code: 'M101',
      attended: 10,
      eligible: 12,
      not_attended: 2,
      cancelled: 0,
      notes: 'Midterm period',
    }
    addSummary(summary)
    const stored = getSummaries()
    expect(stored).toHaveLength(1)
    expect(stored[0].subject_name).toBe('Math')
    expect(stored[0].attended).toBe(10)
  })

  it('removes a summary by id', () => {
    addSummary({ start_date: '2026-08-01', end_date: '2026-08-15', attended: 1, eligible: 2 })
    const [s] = getSummaries()
    removeSummary(s.id)
    expect(getSummaries()).toHaveLength(0)
  })

  it('normalizes negative values to zero', () => {
    setSummaries([
      { start_date: '2026-08-01', end_date: '2026-08-02', attended: -5, eligible: -2, not_attended: -1, cancelled: -3 },
    ])
    const [s] = getSummaries()
    expect(s.attended).toBe(0)
    expect(s.eligible).toBe(0)
    expect(s.not_attended).toBe(0)
    expect(s.cancelled).toBe(0)
  })

  it('generates an id when missing', () => {
    addSummary({ start_date: '2026-08-01', end_date: '2026-08-02', attended: 1, eligible: 2 })
    const [s] = getSummaries()
    expect(s.id).toBeTruthy()
  })
})

describe('calculateStats with summaries', () => {
  beforeEach(() => {
    clearStores()
    setTimetable([mathSlot, physicsSlot])
  })

  it('merges daily records and manual summaries', () => {
    markAttendance('math-mon', '2026-08-04', 'attended')
    markAttendance('phy-tue', '2026-08-05', 'attended')
    setSummaries([
      { start_date: '2026-08-01', end_date: '2026-08-31', subject_name: 'Math', subject_code: 'M101', attended: 8, eligible: 10, not_attended: 2, cancelled: 0 },
    ])

    const stats = calculateStats()
    expect(stats.overall.attended).toBe(9) // daily physics 1 + summary math 8
    expect(stats.overall.eligible).toBe(11) // daily physics 1 + summary math 10
    expect(stats.overall.notAttended).toBe(2)
    expect(stats.subjects.find((s) => s.subject_code === 'M101').attended).toBe(8)
    expect(stats.subjects.find((s) => s.subject_code === 'P201').attended).toBe(1)
  })

  it('overrides daily records covered by a subject summary', () => {
    markAttendance('math-mon', '2026-08-04', 'attended')
    markAttendance('math-mon', '2026-08-11', 'not_attended')
    setSummaries([
      { start_date: '2026-08-01', end_date: '2026-08-31', subject_name: 'Math', subject_code: 'M101', attended: 5, eligible: 6, not_attended: 1, cancelled: 0 },
    ])

    const stats = calculateStats()
    expect(stats.overall.attended).toBe(5)
    expect(stats.overall.eligible).toBe(6)
    expect(stats.overall.notAttended).toBe(1)
  })

  it('keeps uncovered daily records when summary is for another subject', () => {
    markAttendance('math-mon', '2026-08-04', 'attended')
    setSummaries([
      { start_date: '2026-08-01', end_date: '2026-08-31', subject_name: 'Physics', subject_code: 'P201', attended: 3, eligible: 4, not_attended: 1, cancelled: 0 },
    ])

    const stats = calculateStats()
    expect(stats.overall.attended).toBe(4)
    expect(stats.overall.eligible).toBe(5)
    expect(stats.subjects.find((s) => s.subject_code === 'M101').attended).toBe(1)
    expect(stats.subjects.find((s) => s.subject_code === 'P201').attended).toBe(3)
  })

  it('applies overall-only summaries without subject breakdown', () => {
    setSummaries([
      { start_date: '2026-08-01', end_date: '2026-08-31', attended: 20, eligible: 25, not_attended: 5, cancelled: 0 },
    ])

    const stats = calculateStats()
    expect(stats.overall.attended).toBe(20)
    expect(stats.overall.eligible).toBe(25)
    expect(stats.subjects).toHaveLength(0)
  })

  it('derives missed count when not_attended is omitted', () => {
    setSummaries([
      { start_date: '2026-08-01', end_date: '2026-08-31', subject_name: 'Math', subject_code: 'M101', attended: 7, eligible: 10, cancelled: 1 },
    ])

    const stats = calculateStats()
    expect(stats.overall.notAttended).toBe(2)
    expect(stats.subjects[0].notAttended).toBe(2)
  })

  it('ignores summaries with zero eligible', () => {
    setSummaries([
      { start_date: '2026-08-01', end_date: '2026-08-31', attended: 0, eligible: 0, not_attended: 0, cancelled: 0 },
    ])

    const stats = calculateStats()
    expect(stats.overall.percentage).toBe(0)
    expect(stats.subjects).toHaveLength(0)
  })
})
