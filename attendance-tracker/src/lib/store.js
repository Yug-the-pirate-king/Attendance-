import { supabase, hasBackend } from './supabaseClient'
import { computeLectureCount, sortByTime } from './helpers'
import { enqueueSyncOperation, processSyncQueue, removeSyncOperation } from './syncQueue'

const STUDENT_KEY = 'att_student'
const TIMETABLE_KEY = 'att_timetable'
const OVERRIDES_KEY = 'att_timetable_overrides'
const HOLIDAYS_KEY = 'att_holidays'
const RECORDS_KEY = 'att_records'
const SUMMARIES_KEY = 'att_summaries'
const SYNCED_KEY = 'att_remote_synced'
const SCHEMA_VERSION_KEY = 'att_schema_version'
const SCHEMA_VERSION = 5

let currentUserId = null
let isSyncing = false
const activeWriteIds = new Set()

function withPendingWrite(asyncFn) {
  return async (...args) => {
    const requestId = generateId()
    activeWriteIds.add(requestId)
    try {
      return await asyncFn(...args)
    } finally {
      activeWriteIds.delete(requestId)
    }
  }
}

function hasPendingWrites() {
  return activeWriteIds.size > 0
}

async function executeRemote(queueItem, asyncFn, ...args) {
  return withPendingWrite(async () => {
    try {
      const result = await asyncFn(...args)
      // If this operation had been queued previously, remove it on success.
      if (queueItem?.id) await removeSyncOperation(queueItem.id)
      return result
    } catch (err) {
      console.error('remote operation failed, enqueueing for retry', err)
      await enqueueSyncOperation(queueItem)
      throw err
    }
  })()
}

export async function processPendingSync() {
  if (!hasBackend || !supabase || !currentUserId) return { processed: 0, failed: 0 }
  return processSyncQueue(async (item) => {
    if (item.table === 'students') {
      await upsertStudentRemote(item.payload)
    } else if (item.table === 'timetable') {
      await saveTimetableRemote(item.payload)
    } else if (item.table === 'attendance_records') {
      await saveRecordRemote(item.payload)
    } else if (item.table === 'attendance_summaries') {
      await saveSummariesRemote(item.payload)
    } else {
      throw new Error(`Unknown sync queue table: ${item.table}`)
    }
  })
}

function generateId() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch (err) {
    console.warn(`Corrupted localStorage key "${key}", clearing.`, err)
    localStorage.removeItem(key)
    return fallback
  }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}

// ---- Current signed-in user (set from App.jsx auth listener) ----

export function setCurrentUserId(userId) {
  currentUserId = userId || null
}

export function getCurrentUserId() {
  return currentUserId
}

// ---- Student / User ----

export function getStudent() {
  return read(STUDENT_KEY, null)
}

export function setStudent(student) {
  const existing = getStudent() || {}
  const id = currentUserId || existing.id || generateId()
  const next = { ...existing, ...student, id }
  write(STUDENT_KEY, next)
  if (hasBackend && currentUserId) {
    executeRemote({ table: 'students', payload: next }, upsertStudentRemote, next).catch((err) =>
      console.error('sync student failed', err)
    )
  }
  return next
}

export function updateStudent(patch) {
  const current = getStudent()
  if (!current) return null
  const next = { ...current, ...patch }
  write(STUDENT_KEY, next)
  if (hasBackend && currentUserId) {
    executeRemote({ table: 'students', payload: next }, upsertStudentRemote, next).catch((err) => console.error('sync student failed', err))
  }
  return next
}

export async function saveStudentProfile(student) {
  write(STUDENT_KEY, student)
  if (hasBackend && student?.id) {
    await executeRemote({ table: 'students', payload: student }, upsertStudentRemote, student)
  }
  return student
}

export async function isRollNumberTaken(rollNumber) {
  if (!hasBackend || !supabase || !rollNumber) return false

  // Prefer secure RPC that does not expose other users' record IDs.
  try {
    const { data, error } = await supabase.rpc('is_roll_number_taken', { roll_number: rollNumber })
    if (!error) return !!data
  } catch (err) {
    console.warn('RPC roll number check failed, falling back', err)
  }

  const { data, error } = await supabase
    .from('students')
    .select('id')
    .eq('roll_number', rollNumber)
    .maybeSingle()
  if (error) {
    console.error('roll number check error', error)
    return false
  }
  return data ? data.id !== currentUserId : false
}

// ---- Timetable ----

export function getTimetable() {
  return read(TIMETABLE_KEY, [])
}

export function setTimetable(rows) {
  const student = getStudent()
  const normalized = rows.map((row) => ({
    id: row.id || generateId(),
    base_id: row.base_id || row.id || generateId(),
    student_id: student?.id || currentUserId || null,
    day_of_week: row.day_of_week,
    subject_name: row.subject_name?.trim(),
    subject_code: row.subject_code?.trim() || '',
    teacher_name: row.teacher_name?.trim() || '',
    room_number: row.room_number?.trim() || '',
    start_time: row.start_time,
    end_time: row.end_time,
    batch: row.batch || 'ALL',
    credits: Number(row.credits) > 0 ? Number(row.credits) : 1,
    lecture_count: computeLectureCount(row.start_time, row.end_time),
    effective_from: row.effective_from || '',
    effective_until: row.effective_until || '',
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || new Date().toISOString(),
  }))
  write(TIMETABLE_KEY, normalized)
  if (hasBackend && currentUserId) {
    executeRemote({ table: 'timetable', payload: normalized }, saveTimetableRemote, normalized).catch((err) => console.error('sync timetable failed', err))
  }
  return normalized
}

export function getTimetableOverrides() {
  return read(OVERRIDES_KEY, [])
}

export function setTimetableOverrides(overrides) {
  write(OVERRIDES_KEY, overrides)
  if (hasBackend && currentUserId) {
    executeRemote({ table: 'timetable_overrides', payload: overrides }, saveOverridesRemote, overrides).catch((err) =>
      console.error('sync overrides failed', err)
    )
  }
  return overrides
}

export function addTimetableOverride(override) {
  const existing = getTimetableOverrides()
  const next = {
    id: override.id || generateId(),
    student_id: currentUserId,
    date: override.date,
    timetable_id: override.timetable_id,
    action: override.action || 'CANCEL',
    subject_name: override.subject_name || '',
    subject_code: override.subject_code || '',
    teacher_name: override.teacher_name || '',
    room_number: override.room_number || '',
    start_time: override.start_time || '',
    end_time: override.end_time || '',
    lecture_count: override.lecture_count || 0,
    batch: override.batch || 'ALL',
    notes: override.notes || '',
    created_at: override.created_at || new Date().toISOString(),
  }
  const filtered = existing.filter((o) => !(o.date === next.date && o.timetable_id === next.timetable_id))
  const updated = [...filtered, next]
  return setTimetableOverrides(updated)
}

export function removeTimetableOverride(date, timetableId) {
  const existing = getTimetableOverrides()
  const updated = existing.filter((o) => !(o.date === date && o.timetable_id === timetableId))
  return setTimetableOverrides(updated)
}

export function getHolidays() {
  return read(HOLIDAYS_KEY, [])
}

export function setHolidays(holidays) {
  const normalized = holidays.map((h) => ({
    id: h.id || generateId(),
    student_id: currentUserId,
    date: h.date,
    title: h.title?.trim() || 'Holiday',
    is_academic_break: h.is_academic_break || false,
    created_at: h.created_at || new Date().toISOString(),
  }))
  write(HOLIDAYS_KEY, normalized)
  if (hasBackend && currentUserId) {
    executeRemote({ table: 'holidays', payload: normalized }, saveHolidaysRemote, normalized).catch((err) =>
      console.error('sync holidays failed', err)
    )
  }
  return normalized
}

export function addHoliday(holiday) {
  const existing = getHolidays()
  const filtered = existing.filter((h) => h.date !== holiday.date)
  return setHolidays([...filtered, holiday])
}

export function removeHoliday(date) {
  const existing = getHolidays()
  return setHolidays(existing.filter((h) => h.date !== date))
}

export function getSummaries() {
  return read(SUMMARIES_KEY, [])
}

export function setSummaries(summaries) {
  const normalized = summaries.map((s) => ({
    id: s.id || generateId(),
    student_id: currentUserId,
    start_date: s.start_date,
    end_date: s.end_date,
    subject_name: s.subject_name?.trim() || '',
    subject_code: s.subject_code?.trim() || '',
    attended: Math.max(0, Number(s.attended) || 0),
    eligible: Math.max(0, Number(s.eligible) || 0),
    not_attended: s.not_attended === undefined || s.not_attended === null || s.not_attended === '' ? null : Math.max(0, Number(s.not_attended) || 0),
    cancelled: Math.max(0, Number(s.cancelled) || 0),
    notes: s.notes?.trim() || '',
    created_at: s.created_at || new Date().toISOString(),
  }))
  write(SUMMARIES_KEY, normalized)
  if (hasBackend && currentUserId) {
    executeRemote({ table: 'attendance_summaries', payload: normalized }, saveSummariesRemote, normalized).catch((err) =>
      console.error('sync summaries failed', err)
    )
  }
  return normalized
}

export function addSummary(summary) {
  const existing = getSummaries()
  return setSummaries([...existing.filter((s) => s.id !== summary.id), summary])
}

export function removeSummary(id) {
  const existing = getSummaries()
  return setSummaries(existing.filter((s) => s.id !== id))
}

function isDateInRange(dateString, effectiveFrom, effectiveUntil) {
  if (!dateString) return false
  if (effectiveFrom && dateString < effectiveFrom) return false
  if (effectiveUntil && dateString > effectiveUntil) return false
  return true
}

export function getScheduleForDate(date, studentBatch = 'ALL') {
  const dateString = typeof date === 'string' ? date : date.toISOString().slice(0, 10)
  const dayName = new Date(dateString + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long' })
  const timetable = getTimetable()
  const overrides = getTimetableOverrides()
  const holidays = getHolidays()

  const holiday = holidays.find((h) => h.date === dateString)
  if (holiday && holiday.is_academic_break) return { holiday, slots: [] }

  // Group recurring rows by base_id and pick the version active on this date.
  const baseMap = new Map()
  timetable
    .filter((t) => t.day_of_week === dayName && (t.batch === 'ALL' || t.batch === studentBatch))
    .forEach((row) => {
      if (!isDateInRange(dateString, row.effective_from, row.effective_until)) return
      const existing = baseMap.get(row.base_id)
      // Prefer the most specific effective range (latest start wins; tie goes to newest).
      if (!existing || (row.effective_from || '') > (existing.effective_from || '') || row.created_at > existing.created_at) {
        baseMap.set(row.base_id, row)
      }
    })

  let slots = Array.from(baseMap.values()).sort((a, b) => a.start_time.localeCompare(b.start_time))

  // Apply date-specific overrides.
  const dateOverrides = overrides.filter((o) => o.date === dateString)
  for (const override of dateOverrides) {
    if (override.action === 'EXTRA') {
      slots.push({
        id: override.id,
        base_id: override.id,
        source: 'override',
        subject_name: override.subject_name,
        subject_code: override.subject_code,
        teacher_name: override.teacher_name,
        room_number: override.room_number,
        start_time: override.start_time,
        end_time: override.end_time,
        lecture_count: override.lecture_count || computeLectureCount(override.start_time, override.end_time) || 1,
        batch: override.batch,
      })
    } else if (override.action === 'CANCEL') {
      slots = slots.filter((s) => s.id !== override.timetable_id && s.base_id !== override.timetable_id)
    } else if (override.action === 'RESCHEDULE') {
      const idx = slots.findIndex((s) => s.id === override.timetable_id || s.base_id === override.timetable_id)
      if (idx >= 0) {
        slots[idx] = { ...slots[idx], ...override, source: 'override' }
      }
    }
  }

  return { holiday: holiday || null, slots: sortByTime(slots) }
}

// ---- Attendance Records ----

export function getRecords() {
  return read(RECORDS_KEY, [])
}

export function getRecord(timetableId, dateString) {
  return getRecords().find(
    (r) => r.timetable_id === timetableId && r.record_date === dateString
  ) || null
}

export function markAttendance(timetableId, dateString, status, lectureSnapshot = null) {
  const student = getStudent()
  const timetable = getTimetable()
  const records = getRecords()
  const existingIndex = records.findIndex(
    (r) => r.timetable_id === timetableId && r.record_date === dateString
  )

  // Resolve the lecture snapshot so historical records are immutable.
  const liveLecture = timetable.find((t) => t.id === timetableId)
  const snapshot = lectureSnapshot || {
    subject_name: liveLecture?.subject_name || '',
    subject_code: liveLecture?.subject_code || '',
    start_time: liveLecture?.start_time || '',
    end_time: liveLecture?.end_time || '',
    lecture_count: liveLecture?.lecture_count || computeLectureCount(liveLecture?.start_time, liveLecture?.end_time) || 1,
    batch: liveLecture?.batch || 'ALL',
  }

  const now = new Date().toISOString()
  const record = {
    id: existingIndex >= 0 ? records[existingIndex].id : generateId(),
    student_id: student?.id || currentUserId || null,
    timetable_id: timetableId,
    record_date: dateString,
    status,
    ...snapshot,
    created_at: existingIndex >= 0 ? records[existingIndex].created_at : now,
    updated_at: now,
  }
  if (existingIndex >= 0) {
    records[existingIndex] = record
  } else {
    records.push(record)
  }
  write(RECORDS_KEY, records)
  if (hasBackend && currentUserId) {
    executeRemote({ table: 'attendance_records', payload: record }, saveRecordRemote, record).catch((err) => console.error('sync record failed', err))
  }
  return record
}

function subjectKey(subjectCode, subjectName) {
  return `${subjectCode || ''}|${subjectName || ''}`.toLowerCase().trim()
}

function summaryMatchesRecord(summary, record) {
  if (!record.record_date) return false
  if (record.record_date < summary.start_date || record.record_date > summary.end_date) return false
  const summaryKey = subjectKey(summary.subject_code, summary.subject_name)
  if (!summaryKey || summaryKey === '|') return true
  const recordKey = subjectKey(record.subject_code, record.subject_name)
  return summaryKey === recordKey
}

// ---- Stats ----

export function calculateStats(records = null, timetable = null, studentBatch = 'ALL', summaries = null) {
  const recs = records || getRecords()
  const tt = timetable || getTimetable()
  const sums = summaries || getSummaries()

  const visibleTimetableIds = new Set(
    tt.filter((t) => t.batch === 'ALL' || t.batch === studentBatch).map((t) => t.id)
  )

  // Summaries override daily records that fall within their date/subject range.
  const uncoveredRecords = recs.filter(
    (r) =>
      visibleTimetableIds.has(r.timetable_id) &&
      !sums.some((s) => summaryMatchesRecord(s, r))
  )

  let totalAttended = 0
  let totalEligible = 0
  let totalNotAttended = 0
  let totalCancelled = 0
  const subjectMap = {}

  uncoveredRecords.forEach((record) => {
    // Prefer the immutable snapshot stored on the record.
    let lecCount = record.lecture_count
    let subjectName = record.subject_name
    let subjectCode = record.subject_code

    // Fallback to live timetable only for legacy records without snapshots.
    if (!lecCount || !subjectName) {
      const lecture = tt.find((t) => t.id === record.timetable_id)
      if (!lecture) return
      lecCount = lecture.lecture_count || computeLectureCount(lecture.start_time, lecture.end_time) || 1
      subjectName = lecture.subject_name
      subjectCode = lecture.subject_code
    }

    if (record.status === 'attended') {
      totalAttended += lecCount
      totalEligible += lecCount
    } else if (record.status === 'not_attended') {
      totalNotAttended += lecCount
      totalEligible += lecCount
    } else if (record.status === 'cancelled') {
      totalCancelled += lecCount
    }

    const key = subjectKey(subjectCode, subjectName)
    if (!subjectMap[key]) {
      const liveLecture = tt.find((t) => t.id === record.timetable_id)
      subjectMap[key] = {
        subject_name: subjectName,
        subject_code: subjectCode,
        attended: 0,
        eligible: 0,
        notAttended: 0,
        cancelled: 0,
        credits: Number(liveLecture?.credits) > 0 ? Number(liveLecture.credits) : 1,
      }
    }
    if (record.status === 'attended') {
      subjectMap[key].attended += lecCount
      subjectMap[key].eligible += lecCount
    } else if (record.status === 'not_attended') {
      subjectMap[key].notAttended += lecCount
      subjectMap[key].eligible += lecCount
    } else if (record.status === 'cancelled') {
      subjectMap[key].cancelled += lecCount
    }
  })

  // Merge manual attendance summaries.
  sums.forEach((summary) => {
    const attended = summary.attended || 0
    const eligible = summary.eligible || 0
    const cancelled = summary.cancelled || 0
    const notAttended =
      summary.not_attended === null || summary.not_attended === undefined
        ? Math.max(0, eligible - attended - cancelled)
        : summary.not_attended

    totalAttended += attended
    totalEligible += eligible
    totalNotAttended += notAttended
    totalCancelled += cancelled

    const key = subjectKey(summary.subject_code, summary.subject_name)
    if (key && key !== '|') {
      if (!subjectMap[key]) {
        const liveLecture = tt.find((t) => t.subject_code === summary.subject_code && t.subject_name === summary.subject_name)
        subjectMap[key] = {
          subject_name: summary.subject_name,
          subject_code: summary.subject_code,
          attended: 0,
          eligible: 0,
          notAttended: 0,
          cancelled: 0,
          credits: Number(liveLecture?.credits) > 0 ? Number(liveLecture.credits) : 1,
        }
      }
      subjectMap[key].attended += attended
      subjectMap[key].eligible += eligible
      subjectMap[key].notAttended += notAttended
      subjectMap[key].cancelled += cancelled
    }
  })

  const overallPercent = totalEligible > 0 ? (totalAttended / totalEligible) * 100 : 0

  // Weighted percentage by subject credits.
  let weightedNumerator = 0
  let weightedDenominator = 0
  Object.values(subjectMap).forEach((nums) => {
    const credits = nums.credits || 1
    weightedNumerator += nums.attended * credits
    weightedDenominator += nums.eligible * credits
  })
  const weightedPercentage = weightedDenominator > 0 ? (weightedNumerator / weightedDenominator) * 100 : 0

  const subjects = Object.values(subjectMap).map((nums) => ({
    subject_name: nums.subject_name,
    subject_code: nums.subject_code,
    attended: nums.attended,
    eligible: nums.eligible,
    notAttended: nums.notAttended,
    cancelled: nums.cancelled,
    credits: nums.credits || 1,
    percentage: nums.eligible > 0 ? (nums.attended / nums.eligible) * 100 : 0,
  }))

  return {
    overall: {
      attended: totalAttended,
      eligible: totalEligible,
      notAttended: totalNotAttended,
      cancelled: totalCancelled,
      percentage: overallPercent,
      weightedPercentage,
    },
    subjects,
  }
}

export function sanitizeCSVField(value) {
  if (value === null || value === undefined) return '""'
  let str = String(value).replace(/"/g, '""')
  // Prevent CSV formula injection by prefixing formula-triggering characters.
  if (/^[=+\-@]/.test(str)) str = `'${str}`
  return `"${str}"`
}

export function exportAttendanceCSV() {
  const records = getRecords()
  const rows = records.map((r) => ({
    Date: r.record_date,
    Day: new Date(r.record_date).toLocaleDateString('en-US', { weekday: 'long' }),
    Subject: r.subject_name || '',
    'Subject Code': r.subject_code || '',
    'Start Time': r.start_time || '',
    'End Time': r.end_time || '',
    'Lecture Count': r.lecture_count || '',
    Status: r.status,
  }))
  if (rows.length === 0) return ''
  const headers = Object.keys(rows[0])
  const csv = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => sanitizeCSVField(row[h])).join(',')),
  ].join('\n')
  return csv
}

export async function clearAllData() {
  if (hasBackend && supabase) {
    try {
      await supabase.auth.signOut()
    } catch (err) {
      console.error('signOut during clear failed', err)
    }
  }
  localStorage.removeItem(STUDENT_KEY)
  localStorage.removeItem(TIMETABLE_KEY)
  localStorage.removeItem(RECORDS_KEY)
  localStorage.removeItem(SYNCED_KEY)
  localStorage.removeItem(SCHEMA_VERSION_KEY)
}

// ---- Local schema migrations ----

export function runMigrations() {
  const currentVersion = Number(localStorage.getItem(SCHEMA_VERSION_KEY)) || 0
  if (currentVersion >= SCHEMA_VERSION) return { migrated: false, version: currentVersion }

  const timetable = getTimetable()
  const records = getRecords()
  let recordsUpdated = 0

  // Migration v1 → v2: snapshot lecture metadata into attendance records.
  if (currentVersion < 2) {
    const updatedRecords = records.map((record) => {
      if (record.subject_name && record.lecture_count) return record
      const lecture = timetable.find((t) => t.id === record.timetable_id)
      if (!lecture) return record
      recordsUpdated += 1
      return {
        ...record,
        subject_name: record.subject_name || lecture.subject_name || '',
        subject_code: record.subject_code || lecture.subject_code || '',
        start_time: record.start_time || lecture.start_time || '',
        end_time: record.end_time || lecture.end_time || '',
        lecture_count: record.lecture_count || lecture.lecture_count || computeLectureCount(lecture.start_time, lecture.end_time) || 1,
        batch: record.batch || lecture.batch || 'ALL',
      }
    })
    if (recordsUpdated > 0) {
      write(RECORDS_KEY, updatedRecords)
    }
  }

  // Migration v2 → v3: add effective dates and base_id to timetable rows.
  if (currentVersion < 3) {
    const existing = getTimetable()
    const migrated = existing.map((row) => ({
      ...row,
      base_id: row.base_id || row.id || generateId(),
      effective_from: row.effective_from || '',
      effective_until: row.effective_until || '',
      updated_at: row.updated_at || row.created_at || new Date().toISOString(),
    }))
    write(TIMETABLE_KEY, migrated)
  }

  // Migration v4 → v5: add credits to timetable rows.
  if (currentVersion < 5) {
    const existing = getTimetable()
    const migrated = existing.map((row) => ({
      ...row,
      credits: Number(row.credits) > 0 ? Number(row.credits) : 1,
      updated_at: row.updated_at || row.created_at || new Date().toISOString(),
    }))
    write(TIMETABLE_KEY, migrated)
  }

  // Ensure student record has new Phase 1 fields.
  const student = getStudent()
  if (student) {
    const nextStudent = {
      ...student,
      subject_goals: student.subject_goals || {},
      semester_id: student.semester_id || null,
      updated_at: student.updated_at || new Date().toISOString(),
    }
    write(STUDENT_KEY, nextStudent)
  }

  localStorage.setItem(SCHEMA_VERSION_KEY, String(SCHEMA_VERSION))
  return { migrated: true, fromVersion: currentVersion, toVersion: SCHEMA_VERSION, recordsUpdated }
}

// ---- Seed data import (dev/import helper) ----

export async function importSeedData(seedTimetable, seedAttendance) {
  if (hasBackend && !currentUserId) {
    return { timetableImported: false, recordsImported: 0, reason: 'no_session' }
  }

  const existing = getTimetable()
  const byKey = (row) =>
    `${row.day_of_week}|${row.subject_name}|${row.start_time}|${row.end_time}|${row.batch || 'ALL'}`

  const existingMap = new Map(existing.map((row) => [byKey(row), row]))
  let rowsAdded = 0
  let rowsPatched = 0

  const merged = seedTimetable.map((seedRow) => {
    const key = byKey(seedRow)
    const existingRow = existingMap.get(key)
    if (existingRow) {
      // Always patch seed-sourced fields so local seed is the source of truth.
      const needsPatch =
        existingRow.teacher_name !== (seedRow.teacher_name?.trim() || '') ||
        existingRow.room_number !== (seedRow.room_number?.trim() || '') ||
        existingRow.subject_code !== (seedRow.subject_code?.trim() || '')
      if (needsPatch) {
        rowsPatched++
        return {
          ...existingRow,
          teacher_name: seedRow.teacher_name?.trim() || '',
          room_number: seedRow.room_number?.trim() || '',
          subject_code: seedRow.subject_code?.trim() || '',
        }
      }
      return existingRow
    }
    rowsAdded++
    const id = generateId()
    return {
      ...seedRow,
      id,
      base_id: id,
      lecture_count: computeLectureCount(seedRow.start_time, seedRow.end_time),
      effective_from: '',
      effective_until: '',
    }
  })

  const seedKeys = new Set(seedTimetable.map(byKey))
  existing.forEach((row) => {
    if (!seedKeys.has(byKey(row))) {
      merged.push(row)
    }
  })

  // Save locally first so the UI can read it immediately.
  setTimetable(merged)

  // When backend is active, push timetable BEFORE saving records, because
  // attendance_records RLS requires the referenced timetable row to exist.
  if (hasBackend && currentUserId) {
    const timetablePayload = merged.map((row) => {
      const { lecture_count: _lectureCount, ...rest } = row
      return { ...rest, student_id: currentUserId }
    })
    try {
      const { error } = await supabase.from('timetable').upsert(timetablePayload, { onConflict: 'id' })
      if (error) console.error('seed timetable sync failed', error)
    } catch (err) {
      console.error('seed timetable sync failed', err)
    }
  }

  let recordsImported = 0
  const records = getRecords()
  seedAttendance.forEach((item) => {
    const lecture = merged.find(
      (t) =>
        t.day_of_week === item.day_of_week &&
        t.subject_name === item.subject_name &&
        t.start_time === item.start_time &&
        t.end_time === item.end_time
    )
    if (!lecture) return
    const already = records.some(
      (r) => r.timetable_id === lecture.id && r.record_date === item.record_date
    )
    if (!already) {
      markAttendance(lecture.id, item.record_date, item.status)
      recordsImported += 1
    }
  })

  return { timetableImported: true, rowsAdded, rowsPatched, recordsImported }
}

// ---- Remote / Supabase sync layer ----

export async function syncFromSupabase(userId) {
  if (!hasBackend || !supabase || !userId) return null
  if (isSyncing) return null
  if (hasPendingWrites()) {
    console.warn('syncFromSupabase skipped: pending writes in progress')
    return null
  }
  isSyncing = true

  try {
    const [
      { data: studentRow },
      { data: timetableRows },
      { data: recordRows },
      { data: overrideRows },
      { data: holidayRows },
      { data: summaryRows },
    ] = await Promise.all([
      supabase.from('students').select('*').eq('id', userId).single(),
      supabase.from('timetable').select('*').eq('student_id', userId).order('start_time', { ascending: true }),
      supabase.from('attendance_records').select('*').eq('student_id', userId),
      supabase.from('timetable_overrides').select('*').eq('student_id', userId),
      supabase.from('holidays').select('*').eq('student_id', userId),
      supabase.from('attendance_summaries').select('*').eq('student_id', userId),
    ])

    if (studentRow) {
      const local = getStudent() || {}
      write(STUDENT_KEY, { ...local, ...studentRow, id: userId })
    }
    if (timetableRows) write(TIMETABLE_KEY, timetableRows)
    if (recordRows) write(RECORDS_KEY, recordRows)
    if (overrideRows) write(OVERRIDES_KEY, overrideRows)
    if (holidayRows) write(HOLIDAYS_KEY, holidayRows)
    if (summaryRows) write(SUMMARIES_KEY, summaryRows)

    localStorage.setItem(SYNCED_KEY, new Date().toISOString())
    return { student: studentRow, timetable: timetableRows, records: recordRows, overrides: overrideRows, holidays: holidayRows, summaries: summaryRows }
  } catch (err) {
    console.error('syncFromSupabase error', err)
    return null
  } finally {
    isSyncing = false
  }
}

export async function migrateLocalDataToSupabase(userId) {
  if (!hasBackend || !supabase || !userId) return { migrated: false }

  const localStudent = getStudent()
  const localTimetable = getTimetable()
  const localRecords = getRecords()

  if (localStudent) {
    await upsertStudentRemote({ ...localStudent, id: userId })
  }

  if (localTimetable.length > 0) {
    await saveTimetableRemote(localTimetable)
  }

  if (localRecords.length > 0) {
    for (const r of localRecords) {
      await saveRecordRemote(r)
    }
  }

  localStorage.setItem(SYNCED_KEY, new Date().toISOString())
  return { migrated: true, timetableCount: localTimetable.length, recordsCount: localRecords.length }
}

async function upsertStudentRemote(student) {
  if (!hasBackend || !supabase || !student?.id) return
  const { id, email, full_name, avatar_url, roll_number, batch, attendance_goal_percent, subject_goals, semester_id, notifications_enabled, theme, onboarding_complete, created_at, updated_at } = student
  const payload = {
    id,
    email: email || '',
    full_name: full_name || '',
    avatar_url: avatar_url || '',
    roll_number: roll_number || '',
    batch: batch || 'ALL',
    attendance_goal_percent: Number(attendance_goal_percent) || 75,
    subject_goals: subject_goals || {},
    semester_id: semester_id || null,
    notifications_enabled: notifications_enabled !== false,
    theme: theme || 'light',
    onboarding_complete: !!onboarding_complete,
    created_at: created_at || new Date().toISOString(),
    updated_at: updated_at || new Date().toISOString(),
  }
  const { error } = await supabase.from('students').upsert(payload, { onConflict: 'id' })
  if (error) throw error
}

async function saveTimetableRemote(rows) {
  if (!hasBackend || !supabase || !currentUserId) return
  // Exclude lecture_count because the database computes it from start/end times.
  const payload = rows.map((row) => {
    const { lecture_count: _lectureCount, ...rest } = row
    return {
      ...rest,
      student_id: currentUserId,
      credits: Number(row.credits) > 0 ? Number(row.credits) : 1,
      effective_from: row.effective_from || null,
      effective_until: row.effective_until || null,
    }
  })
  const { error } = await supabase.from('timetable').upsert(payload, { onConflict: 'id' })
  if (error) throw error
}

async function saveOverridesRemote(overrides) {
  if (!hasBackend || !supabase || !currentUserId) return
  const payload = overrides.map((o) => ({
    ...o,
    student_id: currentUserId,
  }))
  const { error } = await supabase.from('timetable_overrides').upsert(payload, { onConflict: 'student_id,date,timetable_id' })
  if (error) throw error
}

async function saveHolidaysRemote(holidays) {
  if (!hasBackend || !supabase || !currentUserId) return
  const payload = holidays.map((h) => ({
    ...h,
    student_id: currentUserId,
  }))
  const { error } = await supabase.from('holidays').upsert(payload, { onConflict: 'student_id,date' })
  if (error) throw error
}

async function saveSummariesRemote(summaries) {
  if (!hasBackend || !supabase || !currentUserId) return
  const payload = summaries.map((s) => ({
    id: s.id,
    student_id: currentUserId,
    start_date: s.start_date,
    end_date: s.end_date,
    subject_name: s.subject_name || '',
    subject_code: s.subject_code || '',
    attended: s.attended,
    eligible: s.eligible,
    not_attended: s.not_attended === null || s.not_attended === undefined ? Math.max(0, s.eligible - s.attended - s.cancelled) : s.not_attended,
    cancelled: s.cancelled || 0,
    notes: s.notes || '',
    created_at: s.created_at || new Date().toISOString(),
  }))
  const { error } = await supabase.from('attendance_summaries').upsert(payload, { onConflict: 'id' })
  if (error) throw error
}

async function saveRecordRemote(record) {
  if (!hasBackend || !supabase || !currentUserId) return
  const payload = {
    id: record.id,
    student_id: currentUserId,
    timetable_id: record.timetable_id,
    record_date: record.record_date,
    status: record.status,
    subject_name: record.subject_name || '',
    subject_code: record.subject_code || '',
    start_time: record.start_time || '',
    end_time: record.end_time || '',
    lecture_count: record.lecture_count || 1,
    batch: record.batch || 'ALL',
    notes: record.notes || '',
    created_at: record.created_at || new Date().toISOString(),
  }
  const { error } = await supabase.from('attendance_records').upsert(payload, { onConflict: 'student_id,timetable_id,record_date' })
  if (error) throw error
}
