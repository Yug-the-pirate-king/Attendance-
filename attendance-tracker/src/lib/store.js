import { supabase, hasBackend } from './supabaseClient'
import { computeLectureCount } from './helpers'
import { enqueueSyncOperation, processSyncQueue, removeSyncOperation } from './syncQueue'

const STUDENT_KEY = 'att_student'
const TIMETABLE_KEY = 'att_timetable'
const RECORDS_KEY = 'att_records'
const SYNCED_KEY = 'att_remote_synced'
const SCHEMA_VERSION_KEY = 'att_schema_version'
const SCHEMA_VERSION = 2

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
    student_id: student?.id || currentUserId || null,
    day_of_week: row.day_of_week,
    subject_name: row.subject_name?.trim(),
    subject_code: row.subject_code?.trim() || '',
    teacher_name: row.teacher_name?.trim() || '',
    room_number: row.room_number?.trim() || '',
    start_time: row.start_time,
    end_time: row.end_time,
    batch: row.batch || 'ALL',
    lecture_count: computeLectureCount(row.start_time, row.end_time),
    created_at: row.created_at || new Date().toISOString(),
  }))
  write(TIMETABLE_KEY, normalized)
  if (hasBackend && currentUserId) {
    executeRemote({ table: 'timetable', payload: normalized }, saveTimetableRemote, normalized).catch((err) => console.error('sync timetable failed', err))
  }
  return normalized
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

// ---- Stats ----

export function calculateStats(records = null, timetable = null, studentBatch = 'ALL') {
  const recs = records || getRecords()
  const tt = timetable || getTimetable()

  const visibleTimetableIds = new Set(
    tt.filter((t) => t.batch === 'ALL' || t.batch === studentBatch).map((t) => t.id)
  )

  const relevant = recs.filter((r) => visibleTimetableIds.has(r.timetable_id))

  let totalAttended = 0
  let totalEligible = 0
  let totalNotAttended = 0
  let totalCancelled = 0
  const subjectMap = {}

  relevant.forEach((record) => {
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

    const key = `${subjectCode || ''}|${subjectName}`.toLowerCase().trim()
    if (!subjectMap[key]) subjectMap[key] = { subject_name: subjectName, subject_code: subjectCode, attended: 0, eligible: 0, notAttended: 0, cancelled: 0 }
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

  const overallPercent = totalEligible > 0 ? (totalAttended / totalEligible) * 100 : 0

  const subjects = Object.values(subjectMap).map((nums) => ({
    subject_name: nums.subject_name,
    subject_code: nums.subject_code,
    attended: nums.attended,
    eligible: nums.eligible,
    notAttended: nums.notAttended,
    cancelled: nums.cancelled,
    percentage: nums.eligible > 0 ? (nums.attended / nums.eligible) * 100 : 0,
  }))

  return {
    overall: {
      attended: totalAttended,
      eligible: totalEligible,
      notAttended: totalNotAttended,
      cancelled: totalCancelled,
      percentage: overallPercent,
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
    return {
      ...seedRow,
      id: generateId(),
      lecture_count: computeLectureCount(seedRow.start_time, seedRow.end_time),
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
    const [{ data: studentRow }, { data: timetableRows }, { data: recordRows }] = await Promise.all([
      supabase.from('students').select('*').eq('id', userId).single(),
      supabase.from('timetable').select('*').eq('student_id', userId).order('start_time', { ascending: true }),
      supabase.from('attendance_records').select('*').eq('student_id', userId),
    ])

    if (studentRow) {
      const local = getStudent() || {}
      write(STUDENT_KEY, { ...local, ...studentRow, id: userId })
    }
    if (timetableRows) write(TIMETABLE_KEY, timetableRows)
    if (recordRows) write(RECORDS_KEY, recordRows)

    localStorage.setItem(SYNCED_KEY, new Date().toISOString())
    return { student: studentRow, timetable: timetableRows, records: recordRows }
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
    return { ...rest, student_id: currentUserId }
  })
  const { error } = await supabase.from('timetable').upsert(payload, { onConflict: 'id' })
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
