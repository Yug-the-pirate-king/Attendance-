import { describe, it, expect, beforeEach } from 'vitest'
import { setTimetable, markAttendance, updateStudent } from '../store'
import { getFutureScheduleUntil, predictAttendance, predictScenarios, simulateFullDayBunk, recoveryProjection } from '../predictor'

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
  credits: 3,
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
  credits: 4,
  lecture_count: 1,
  effective_from: '',
  effective_until: '',
}

const wedSlot = {
  id: 'chem-wed',
  base_id: 'chem-wed-base',
  day_of_week: 'Wednesday',
  subject_name: 'Chemistry',
  subject_code: 'C301',
  teacher_name: 'Prof. C',
  room_number: '303',
  start_time: '11:00',
  end_time: '12:00',
  batch: 'ALL',
  credits: 2,
  lecture_count: 1,
  effective_from: '',
  effective_until: '',
}

describe('predictor', () => {
  beforeEach(() => {
    clearStores()
    updateStudent({ attendance_goal_percent: 75, batch: 'ALL' })
  })

  it('gets future schedule until a target date', () => {
    setTimetable([mathSlot, physicsSlot, wedSlot])
    const future = getFutureScheduleUntil('2026-08-31')
    const dates = future.map((d) => d.date)
    expect(dates.length).toBeGreaterThan(0)
    expect(dates[0]).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('predicts attendance under all-attended scenario', () => {
    setTimetable([mathSlot, physicsSlot])
    markAttendance('math-mon', '2026-08-03', 'attended')
    markAttendance('phy-tue', '2026-08-04', 'attended')

    const prediction = predictAttendance('2026-08-31', 1, 'ALL')
    expect(prediction.overall.eligible).toBeGreaterThanOrEqual(2)
    expect(prediction.overall.attended).toBe(prediction.overall.eligible)
    expect(prediction.overall.percentage).toBe(100)
  })

  it('predicts scenarios with decreasing attendance', () => {
    setTimetable([mathSlot, physicsSlot])
    markAttendance('math-mon', '2026-08-03', 'attended')
    markAttendance('phy-tue', '2026-08-04', 'attended')

    const scenarios = predictScenarios('2026-08-31', 'ALL')
    const allAttended = scenarios.find((s) => s.key === 'all_attended')
    const allMiss = scenarios.find((s) => s.key === 'all_miss')
    expect(allAttended.overall.percentage).toBeGreaterThanOrEqual(allMiss.overall.percentage)
    expect(allMiss.overall.eligible).toBeGreaterThan(allMiss.overall.attended)
  })

  it('simulates full day bunk impact', () => {
    setTimetable([mathSlot, physicsSlot])
    markAttendance('math-mon', '2026-08-03', 'attended')
    markAttendance('phy-tue', '2026-08-04', 'attended')

    const simulation = simulateFullDayBunk('Monday', 'ALL')
    expect(simulation.missedLectures).toBeGreaterThan(0)
    expect(simulation.overall.eligible).toBeGreaterThan(simulation.overall.attended)
  })

  it('returns no_data recovery when no attendance data', () => {
    setTimetable([])
    const recovery = recoveryProjection(75, 'ALL')
    expect(recovery.status).toBe('no_data')
  })

  it('recovery returns above_target when already above', () => {
    setTimetable([mathSlot])
    markAttendance('math-mon', '2026-08-03', 'attended')
    markAttendance('math-mon', '2026-08-10', 'attended')

    const recovery = recoveryProjection(50, 'ALL')
    expect(recovery.status).toBe('above_target')
  })

  it('computes catch_up needed correctly', () => {
    setTimetable([mathSlot])
    markAttendance('math-mon', '2026-08-03', 'not_attended')

    const recovery = recoveryProjection(75, 'ALL')
    expect(recovery.status).toBe('catch_up')
    expect(recovery.needed).toBeGreaterThan(0)
  })
})
