import { addDays, isAfter, startOfDay, parseISO } from 'date-fns'
import { getScheduleForDate, calculateStats } from './store'
import { toISODate } from './helpers'

const SCENARIOS = {
  all_attended: { label: '100% attend', attendanceRate: 1 },
  mixed: { label: '50% attend', attendanceRate: 0.5 },
  all_miss: { label: 'All miss', attendanceRate: 0 },
}

function todayDate() {
  return startOfDay(new Date())
}

export function getFutureScheduleUntil(untilDate, studentBatch = 'ALL') {
  const target = typeof untilDate === 'string' ? parseISO(`${untilDate}T00:00:00`) : untilDate
  const today = todayDate()
  if (isAfter(today, target)) return []
  const days = []
  let current = today
  while (current <= target) {
    const dateString = toISODate(current)
    const { slots, holiday } = getScheduleForDate(dateString, studentBatch)
    if (!holiday && slots.length > 0) {
      days.push({ date: dateString, slots })
    }
    current = addDays(current, 1)
  }
  return days
}

export function predictAttendance(targetDate, scenarioRate = 1, studentBatch = 'ALL') {
  const stats = calculateStats(null, null, studentBatch)
  const future = getFutureScheduleUntil(targetDate, studentBatch)

  const subjectDeltas = {}
  let futureAttended = 0
  let futureEligible = 0

  future.forEach((day) => {
    day.slots.forEach((slot) => {
      const key = subjectKey(slot.subject_code, slot.subject_name)
      if (!subjectDeltas[key]) {
        subjectDeltas[key] = {
          subject_name: slot.subject_name,
          subject_code: slot.subject_code,
          attended: 0,
          eligible: 0,
        }
      }
      const lecCount = slot.lecture_count || 1
      subjectDeltas[key].eligible += lecCount
      futureEligible += lecCount
      if (scenarioRate >= 1) {
        subjectDeltas[key].attended += lecCount
        futureAttended += lecCount
      } else if (scenarioRate > 0) {
        // Deterministic split: first N lectures attended per subject to avoid randomness.
        const attendedCount = Math.round(lecCount * scenarioRate)
        subjectDeltas[key].attended += attendedCount
        futureAttended += attendedCount
      }
    })
  })

  const projectedOverall = {
    attended: stats.overall.attended + futureAttended,
    eligible: stats.overall.eligible + futureEligible,
    percentage:
      stats.overall.eligible + futureEligible > 0
        ? ((stats.overall.attended + futureAttended) / (stats.overall.eligible + futureEligible)) * 100
        : 0,
  }

  const projectedSubjects = stats.subjects.map((subj) => {
    const key = subjectKey(subj.subject_code, subj.subject_name)
    const delta = subjectDeltas[key] || { attended: 0, eligible: 0 }
    const attended = subj.attended + delta.attended
    const eligible = subj.eligible + delta.eligible
    return {
      ...subj,
      attended,
      eligible,
      percentage: eligible > 0 ? (attended / eligible) * 100 : 0,
      deltaAttended: delta.attended,
      deltaEligible: delta.eligible,
    }
  })

  return {
    overall: projectedOverall,
    subjects: projectedSubjects,
    futureDays: future.length,
    futureLectures: futureEligible,
  }
}

export function predictScenarios(targetDate, studentBatch = 'ALL') {
  return Object.entries(SCENARIOS).map(([key, { label, attendanceRate }]) => ({
    key,
    label,
    ...predictAttendance(targetDate, attendanceRate, studentBatch),
  }))
}

export function simulateFullDayBunk(dayOfWeek, studentBatch = 'ALL') {
  const stats = calculateStats(null, null, studentBatch)
  let simulatedMissed = 0
  const subjectDeltas = {}

  const today = todayDate()
  // Find next occurrence of the chosen day of week starting from today.
  let checkDate = today
  let found = false
  for (let i = 0; i < 14; i += 1) {
    const dateString = toISODate(checkDate)
    const dayName = new Date(dateString + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long' })
    if (dayName === dayOfWeek) {
      const { slots, holiday } = getScheduleForDate(dateString, studentBatch)
      if (!holiday && slots.length > 0) {
        slots.forEach((slot) => {
          const lecCount = slot.lecture_count || 1
          simulatedMissed += lecCount
          const key = subjectKey(slot.subject_code, slot.subject_name)
          if (!subjectDeltas[key]) {
            subjectDeltas[key] = { subject_name: slot.subject_name, subject_code: slot.subject_code, missed: 0, eligible: 0 }
          }
          subjectDeltas[key].missed += lecCount
          subjectDeltas[key].eligible += lecCount
        })
        found = true
        break
      }
    }
    checkDate = addDays(checkDate, 1)
  }

  if (!found) {
    return {
      overall: { ...stats.overall },
      subjects: stats.subjects,
      missedLectures: 0,
    }
  }

  const projectedSubjects = stats.subjects.map((subj) => {
    const key = subjectKey(subj.subject_code, subj.subject_name)
    const delta = subjectDeltas[key] || { missed: 0, eligible: 0 }
    const attended = subj.attended
    const eligible = subj.eligible + delta.eligible
    const notAttended = subj.notAttended + delta.missed
    return {
      ...subj,
      eligible,
      notAttended,
      percentage: eligible > 0 ? (attended / eligible) * 100 : 0,
    }
  })

  const overallEligible = stats.overall.eligible + simulatedMissed
  const overallNotAttended = stats.overall.notAttended + simulatedMissed
  const overallAttended = stats.overall.attended

  return {
    overall: {
      attended: overallAttended,
      eligible: overallEligible,
      notAttended: overallNotAttended,
      percentage: overallEligible > 0 ? (overallAttended / overallEligible) * 100 : 0,
    },
    subjects: projectedSubjects,
    missedLectures: simulatedMissed,
  }
}

export function recoveryProjection(targetPercent, studentBatch = 'ALL') {
  const stats = calculateStats(null, null, studentBatch)
  const target = targetPercent / 100
  const { attended, eligible } = stats.overall
  if (eligible === 0) return { status: 'no_data', needed: 0, weeks: null, percentage: 0 }
  if (attended / eligible >= target) return { status: 'above_target', needed: 0, weeks: 0, percentage: (attended / eligible) * 100 }

  let needed = 0
  let projectedEligible = eligible
  let projectedAttended = attended

  while (projectedAttended / projectedEligible < target && needed < 365) {
    needed += 1
    projectedEligible += 1
    projectedAttended += 1
  }

  if (needed === 0) {
    return { status: 'above_target', needed: 0, weeks: 0, percentage: (attended / eligible) * 100 }
  }

  // Count average lectures per week going forward.
  const today = todayDate()
  const nextWeek = addDays(today, 7)
  const future = getFutureScheduleUntil(nextWeek, studentBatch)
  const weeklyLectures = future.reduce((sum, day) => sum + day.slots.reduce((s, slot) => s + (slot.lecture_count || 1), 0), 0)
  const weeks = weeklyLectures > 0 ? Math.ceil(needed / weeklyLectures) : null

  return {
    status: 'catch_up',
    needed,
    weeks,
    percentage: (projectedAttended / projectedEligible) * 100,
  }
}

function subjectKey(subjectCode, subjectName) {
  return `${subjectCode || ''}|${subjectName || ''}`.toLowerCase().trim()
}

export { SCENARIOS }
