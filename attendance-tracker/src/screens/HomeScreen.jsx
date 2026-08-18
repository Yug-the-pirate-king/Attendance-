import { useState, useMemo, useCallback } from 'react'
import { ChevronLeft, ChevronRight, Calendar, CalendarDays, Plus, Trash2, Save, Pencil, ChevronDown } from 'lucide-react'
import { addMinutes, format, parse, addMonths } from 'date-fns'
import LectureCard from '../components/LectureCard'
import BottomSheet from '../components/BottomSheet'
import CalendarGrid from '../components/CalendarGrid'
import {
  toISODate,
  getDayName,
  getWeekDates,
  formatDisplayDate,
  isToday,
  nextDay,
  previousDay,
  sortByTime,
  computeLectureCount,
  DAYS,
} from '../lib/helpers'
import {
  getTimetable,
  getRecords,
  getRecord,
  markAttendance,
  setTimetable,
  getScheduleForDate,
} from '../lib/store'

const EMPTY_ROW = {
  day_of_week: 'Monday',
  subject_name: '',
  subject_code: '',
  teacher_name: '',
  room_number: '',
  start_time: '09:00',
  end_time: '10:00',
  duration_hours: 1,
  batch: 'ALL',
}

const DURATION_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]
const BATCH_OPTIONS = [
  { value: 'ALL', label: 'ALL' },
  { value: 'Batch 1', label: 'Batch 1' },
  { value: 'Batch 2', label: 'Batch 2' },
]

function generateTimeSlots() {
  const slots = []
  for (let h = 8; h <= 18; h++) {
    for (let m = 0; m < 60; m += 30) {
      slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
    }
  }
  return slots
}

const TIME_SLOTS = generateTimeSlots()

function Select({ label, value, onChange, options, placeholder }) {
  return (
    <div className="w-full">
      {label && (
        <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide mb-1">{label}</p>
      )}
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-sm)] px-3 py-2 pr-8 text-sm text-[var(--ink)] appearance-none focus:outline-none focus:ring-2 focus:ring-[var(--marigold)] min-h-[44px]"
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => {
            const isObj = typeof opt === 'object' && opt !== null
            const val = isObj ? opt.value : opt
            const lbl = isObj ? opt.label : opt
            return (
              <option key={val} value={val}>
                {lbl}
              </option>
            )
          })}
        </select>
        <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-[var(--ink-soft)]" />
      </div>
    </div>
  )
}

export default function HomeScreen({ student, onOpenStats, onStatsRefresh, dataVersion = 0 }) {
  const [selectedDate, setSelectedDate] = useState(new Date())
  const [calendarMonth, setCalendarMonth] = useState(new Date())
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const dateString = toISODate(selectedDate)
  const dayName = getDayName(selectedDate)
  const weekDates = getWeekDates(selectedDate)

  const allTimetable = useMemo(() => {
    void refreshKey
    void dataVersion
    return getTimetable()
  }, [refreshKey, dataVersion])

  const visibleSchedule = useMemo(() => {
    void refreshKey
    void dataVersion
    const { slots } = getScheduleForDate(selectedDate, student?.batch)
    return slots
  }, [selectedDate, student?.batch, refreshKey, dataVersion])

  const subjectOptions = useMemo(() => {
    const set = new Set(allTimetable.map((t) => t.subject_name).filter(Boolean))
    return [...set].sort()
  }, [allTimetable])

  const codeOptions = useMemo(() => {
    const set = new Set(allTimetable.map((t) => t.subject_code).filter(Boolean))
    return [...set].sort()
  }, [allTimetable])

  const teacherOptions = useMemo(() => {
    const set = new Set(allTimetable.map((t) => t.teacher_name).filter(Boolean))
    return [...set].sort()
  }, [allTimetable])

  const roomOptions = useMemo(() => {
    const set = new Set(allTimetable.map((t) => t.room_number).filter(Boolean))
    return [...set].sort()
  }, [allTimetable])

  const handleStatusChange = useCallback(
    (timetableId, status, lecture) => {
      const snapshot = lecture
        ? {
            subject_name: lecture.subject_name,
            subject_code: lecture.subject_code || '',
            start_time: lecture.start_time,
            end_time: lecture.end_time,
            lecture_count: lecture.lecture_count || computeLectureCount(lecture.start_time, lecture.end_time) || 1,
            batch: lecture.batch || 'ALL',
          }
        : null
      markAttendance(timetableId, dateString, status, snapshot)
      setRefreshKey((k) => k + 1)
      onStatsRefresh?.()
    },
    [dateString, onStatsRefresh]
  )

  const jumpToDate = (date) => {
    setSelectedDate(date)
    setCalendarMonth(date)
    setIsCalendarOpen(false)
  }

  const changeCalendarMonth = (delta) => {
    setCalendarMonth((prev) => addMonths(prev, delta))
  }

  const getDayStatus = useCallback(
    (date) => {
      const ds = toISODate(date)
      const { slots, holiday } = getScheduleForDate(ds, student?.batch)
      const records = getRecords()
      const dayRecords = records.filter((r) => r.record_date === ds)
      const relevantRecords = dayRecords.filter((r) => slots.some((s) => s.id === r.timetable_id || s.base_id === r.timetable_id))
      return {
        hasClasses: slots.length > 0 || holiday != null,
        isHoliday: holiday != null,
        attended: relevantRecords.some((r) => r.status === 'attended'),
        missed: relevantRecords.some((r) => r.status === 'not_attended'),
        cancelled: relevantRecords.some((r) => r.status === 'cancelled'),
        unmarked: slots.length > 0 && relevantRecords.length < slots.length,
      }
    },
    [student?.batch]
  )

  const [editorRows, setEditorRows] = useState([])
  const [effectiveFrom, setEffectiveFrom] = useState('')
  const [rowToDuplicate, setRowToDuplicate] = useState(null)

  const recalcEndTime = (row) => {
    const start = row.start_time || '09:00'
    const duration = Number(row.duration_hours) || 1
    try {
      const startDate = parse(start, 'HH:mm', new Date())
      const endDate = addMinutes(startDate, duration * 60)
      return { ...row, end_time: format(endDate, 'HH:mm') }
    } catch {
      return row
    }
  }

  const openEditor = () => {
    const rows = allTimetable
      .filter((t) => t.day_of_week === dayName && (t.batch === 'ALL' || t.batch === student?.batch))
      .map((row) => ({
        ...row,
        duration_hours: computeLectureCount(row.start_time, row.end_time) || 1,
      }))
    setEditorRows(rows.length > 0 ? rows : [{ ...EMPTY_ROW, day_of_week: dayName, batch: student?.batch || 'ALL' }])
    setIsEditorOpen(true)
  }

  const handleSubjectChange = (index, value) => {
    setEditorRows((prev) => {
      const next = [...prev]
      const match = allTimetable.find((t) => t.subject_name === value)
      next[index] = { ...next[index], subject_name: value }
      if (match) {
        next[index] = {
          ...next[index],
          subject_code: match.subject_code || next[index].subject_code,
          teacher_name: match.teacher_name || next[index].teacher_name,
          room_number: match.room_number || next[index].room_number,
        }
      }
      return next
    })
  }

  const updateEditorRow = (index, field, value) => {
    setEditorRows((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], [field]: value }
      if (field === 'start_time' || field === 'duration_hours') {
        next[index] = recalcEndTime(next[index])
      }
      return next
    })
  }

  const addEditorRow = () => {
    setEditorRows((prev) => {
      const last = prev[prev.length - 1]
      const start = last ? last.end_time : '09:00'
      const newRow = recalcEndTime({
        ...EMPTY_ROW,
        day_of_week: dayName,
        batch: student?.batch || 'ALL',
        start_time: start,
        duration_hours: 1,
      })
      return [...prev, newRow]
    })
  }

  const [pendingDeleteIndex, setPendingDeleteIndex] = useState(null)

  const deleteEditorRow = (index) => {
    if (pendingDeleteIndex === index) {
      setEditorRows((prev) => prev.filter((_, i) => i !== index))
      setPendingDeleteIndex(null)
    } else {
      setPendingDeleteIndex(index)
      setTimeout(() => setPendingDeleteIndex((current) => (current === index ? null : current)), 3000)
    }
  }

  const saveEditor = (effectiveFrom = '') => {
    const validRows = editorRows.filter((r) => r.subject_name.trim() && r.start_time && r.end_time)

    // Validation: end time must be after start time.
    for (const row of validRows) {
      if (row.end_time <= row.start_time) {
        alert(`End time must be after start time for ${row.subject_name || 'a lecture'}.`)
        return
      }
    }

    // Validation: detect overlapping slots for the same batch.
    const sorted = sortByTime(validRows)
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i]
        const b = sorted[j]
        const sameBatch = a.batch === b.batch || a.batch === 'ALL' || b.batch === 'ALL'
        if (!sameBatch) continue
        const overlaps = a.start_time < b.end_time && b.start_time < a.end_time
        if (overlaps) {
          alert(`Time conflict between ${a.subject_name} and ${b.subject_name} (${a.start_time} - ${b.end_time}).`)
          return
        }
      }
    }

    const otherDays = allTimetable.filter(
      (t) => !(t.day_of_week === dayName && (t.batch === 'ALL' || t.batch === student?.batch))
    )

    // If an effective date is set, archive the old version of any changed rows so history stays stable.
    const today = toISODate(new Date())
    const effectiveDate = effectiveFrom || today
    const newRows = sorted.map((row) => {
      const existing = allTimetable.find((t) => t.id === row.id || (t.base_id && t.base_id === row.base_id))
      const changed = existing && (
        existing.start_time !== row.start_time ||
        existing.end_time !== row.end_time ||
        existing.subject_name !== row.subject_name ||
        existing.batch !== row.batch
      )
      if (!changed) return row
      // Preserve existing as-is up to effective date, add a new version from effective date onward.
      return {
        ...row,
        id: generateId(),
        base_id: row.base_id || row.id || generateId(),
        effective_from: effectiveDate,
        effective_until: '',
        updated_at: new Date().toISOString(),
      }
    })

    // Close the previous version of any row that got a new version.
    const archived = otherDays.map((row) => {
      const hasNewVersion = newRows.some((n) => n.base_id === row.base_id && n.id !== row.id)
      if (hasNewVersion && (!row.effective_until || row.effective_until >= effectiveDate)) {
        const prevDay = new Date(effectiveDate)
        prevDay.setDate(prevDay.getDate() - 1)
        const until = toISODate(prevDay)
        return { ...row, effective_until: until, updated_at: new Date().toISOString() }
      }
      return row
    })

    setTimetable([...archived, ...newRows])
    setIsEditorOpen(false)
    setRefreshKey((k) => k + 1)
  }

  return (
    <div className="relative min-h-[calc(100svh-12rem)]">
      {/* Header row */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-xs font-mono font-medium text-[var(--ink-soft)] uppercase tracking-wide">
            {isToday(selectedDate) ? 'Today' : getDayName(selectedDate)}
          </p>
          <h1 className="font-heading font-bold text-2xl text-[var(--ink)]">{formatDisplayDate(selectedDate)}</h1>
        </div>
        <button
          aria-label="Open stats"
          onClick={() => onOpenStats?.()}
          className="flex items-center justify-center w-11 h-11 rounded-full bg-[var(--surface)] border border-[var(--surface-border)] text-[var(--ink-soft)] min-h-[44px] active:scale-95 transition-transform"
        >
          <CalendarDays className="w-5 h-5" />
        </button>
      </div>

      {/* Week strip */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-4 mb-2">
        {weekDates.map((date) => {
          const active = toISODate(date) === dateString
          const isTodayDate = isToday(date)
          return (
            <button
              key={toISODate(date)}
              onClick={() => setSelectedDate(date)}
              className={`flex-shrink-0 flex flex-col items-center justify-center w-12 h-16 rounded-[var(--radius-md)] text-xs font-semibold transition-all border ${
                active
                  ? 'bg-[var(--ink)] border-[var(--ink)] text-[var(--surface)] shadow-md scale-105'
                  : 'bg-[var(--surface)] border-[var(--surface-border)] text-[var(--ink-soft)]'
              }`}
            >
              <span className="uppercase text-[10px]">{date.toLocaleDateString('en-US', { weekday: 'narrow' })}</span>
              <span className="text-base">{date.getDate()}</span>
              {isTodayDate && !active && <span className="w-1 h-1 rounded-full bg-[var(--marigold)] mt-0.5" />}
            </button>
          )
        })}
        <button
          aria-label="Open calendar"
          onClick={() => setIsCalendarOpen(true)}
          className="flex-shrink-0 flex flex-col items-center justify-center w-12 h-16 rounded-[var(--radius-md)] bg-[var(--surface)] border border-[var(--surface-border)] text-[var(--ink-soft)] min-w-[44px] min-h-[44px] active:scale-95 transition-transform"
        >
          <Calendar className="w-5 h-5" />
        </button>
      </div>

      {/* Lectures */}
      <div className="pb-2">
        {visibleSchedule.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-20 px-6">
            <div className="w-20 h-20 rounded-full bg-[var(--slate-soft)] flex items-center justify-center mb-5">
              <CalendarDays className="w-10 h-10 text-[var(--slate)]" />
            </div>
            <p className="font-heading font-semibold text-lg text-[var(--ink)] mb-1">No lectures scheduled</p>
            <p className="text-sm text-[var(--ink-soft)]">Enjoy the free day — or plan ahead from the calendar.</p>
          </div>
        ) : (
          visibleSchedule.map((lecture) => (
            <LectureCard
              key={lecture.id}
              lecture={lecture}
              currentStatus={getRecord(lecture.id, dateString)?.status || ''}
              onStatusChange={handleStatusChange}
            />
          ))
        )}
      </div>

      {/* Edit schedule action */}
      <div className="flex items-center justify-center py-3">
        <button
          onClick={openEditor}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--surface)] border border-[var(--surface-border)] text-[var(--ink)] text-sm font-bold min-h-[40px] active:scale-95 transition-transform"
        >
          <Pencil className="w-4 h-4 text-[var(--marigold)]" />
          Edit {getDayName(selectedDate)} schedule
        </button>
      </div>

      {/* Date navigation arrows (bottom of scroll area) */}
      <div className="flex items-center justify-between pt-2 pb-24">
        <button
          aria-label="Previous day"
          onClick={() => setSelectedDate((d) => previousDay(d))}
          className="flex items-center gap-1 text-xs font-bold text-[var(--ink-soft)] px-3 py-2 rounded-lg border border-[var(--surface-border)] bg-[var(--surface)] min-h-[44px] active:scale-95 transition-transform"
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </button>
        <button
          onClick={() => setSelectedDate(new Date())}
          className="text-xs font-bold text-[var(--marigold-deep)] px-3 py-2 rounded-lg border border-[var(--surface-border)] bg-[var(--surface)] min-h-[44px] active:scale-95 transition-transform"
        >
          Today
        </button>
        <button
          aria-label="Next day"
          onClick={() => setSelectedDate((d) => nextDay(d))}
          className="flex items-center gap-1 text-xs font-bold text-[var(--ink-soft)] px-3 py-2 rounded-lg border border-[var(--surface-border)] bg-[var(--surface)] min-h-[44px] active:scale-95 transition-transform"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Month / date bottom sheet */}
      <BottomSheet isOpen={isCalendarOpen} onClose={() => setIsCalendarOpen(false)} title="Calendar">
        <div className="space-y-4">
          <CalendarGrid
            currentDate={calendarMonth}
            selectedDate={selectedDate}
            onSelectDate={jumpToDate}
            onChangeMonth={changeCalendarMonth}
            getDayStatus={getDayStatus}
          />
          <button
            onClick={() => jumpToDate(new Date())}
            className="w-full bg-[var(--marigold)] text-[var(--surface)] font-bold py-3 rounded-[var(--radius-md)] min-h-[48px] active:opacity-90 transition-opacity"
          >
            Jump to today
          </button>
        </div>
      </BottomSheet>

      {/* Schedule editor bottom sheet */}
      <BottomSheet
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
        title={`Edit ${dayName} schedule`}
      >
        <div className="space-y-3 max-h-[60vh] overflow-y-auto no-scrollbar pb-2">
          {editorRows.map((row, i) => {
            const duration = Number(row.duration_hours) || computeLectureCount(row.start_time, row.end_time) || 1
            const subjectOpts = [...new Set([row.subject_name, ...subjectOptions].filter(Boolean))]
            const codeOpts = [...new Set([row.subject_code, ...codeOptions].filter(Boolean))]
            const teacherOpts = [...new Set([row.teacher_name, ...teacherOptions].filter(Boolean))]
            const roomOpts = [...new Set([row.room_number, ...roomOptions].filter(Boolean))]
            return (
              <div
                key={i}
                className="bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] p-3 space-y-3"
              >
                <Select
                  label="Subject"
                  value={row.subject_name || ''}
                  onChange={(val) => handleSubjectChange(i, val)}
                  options={subjectOpts}
                  placeholder="Pick a subject"
                />

                <div className="grid grid-cols-2 gap-2">
                  <Select
                    label="Code"
                    value={row.subject_code || ''}
                    onChange={(val) => updateEditorRow(i, 'subject_code', val)}
                    options={codeOpts}
                    placeholder="Code"
                  />
                  <Select
                    label="Teacher"
                    value={row.teacher_name || ''}
                    onChange={(val) => updateEditorRow(i, 'teacher_name', val)}
                    options={teacherOpts}
                    placeholder="Teacher"
                  />
                </div>

                <Select
                  label="Room / Lab"
                  value={row.room_number || ''}
                  onChange={(val) => updateEditorRow(i, 'room_number', val)}
                  options={roomOpts}
                  placeholder="Room / Lab"
                />

                <div className="grid grid-cols-3 gap-2">
                  <Select
                    label="Start"
                    value={row.start_time || ''}
                    onChange={(val) => updateEditorRow(i, 'start_time', val)}
                    options={TIME_SLOTS}
                  />
                  <Select
                    label="Hours"
                    value={String(duration)}
                    onChange={(val) => updateEditorRow(i, 'duration_hours', Number(val))}
                    options={DURATION_OPTIONS.map((h) => ({ value: String(h), label: `${h} hr${h === 1 ? '' : 's'}` }))}
                  />
                  <div>
                    <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide mb-1">End</p>
                    <div className="w-full bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-sm)] px-3 py-2 text-sm text-[var(--ink-soft)] flex items-center justify-center">
                      {row.end_time || '--:--'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <Select
                      label="Batch"
                      value={row.batch || 'ALL'}
                      onChange={(val) => updateEditorRow(i, 'batch', val)}
                      options={BATCH_OPTIONS}
                    />
                  </div>
                  <button
                    aria-label={pendingDeleteIndex === i ? 'Confirm delete lecture slot' : 'Delete lecture slot'}
                    onClick={() => deleteEditorRow(i)}
                    className={`ml-2 p-2 rounded-[var(--radius-sm)] active:scale-95 transition-transform self-end min-h-[44px] min-w-[44px] flex items-center justify-center ${
                      pendingDeleteIndex === i
                        ? 'bg-[var(--brick)] text-white'
                        : 'bg-[var(--brick-soft)] text-[var(--brick)]'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )
          })}

          <div className="flex gap-2">
            <button
              onClick={addEditorRow}
              className="flex-1 flex items-center justify-center gap-2 border border-dashed border-[var(--surface-border)] text-[var(--ink-soft)] font-bold py-3 rounded-[var(--radius-md)] min-h-[48px] active:bg-[var(--surface)] transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add lecture
            </button>
            <button
              onClick={() => setRowToDuplicate(0)}
              className="flex-1 flex items-center justify-center gap-2 border border-dashed border-[var(--surface-border)] text-[var(--ink-soft)] font-bold py-3 rounded-[var(--radius-md)] min-h-[48px] active:bg-[var(--surface)] transition-colors"
            >
              Duplicate
            </button>
          </div>

          <div className="bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] p-3 space-y-2">
            <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Apply changes from</p>
            <input
              type="date"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              className="w-full bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-sm)] px-3 py-2 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)] min-h-[44px]"
            />
            <p className="text-[10px] text-[var(--ink-soft)]">
              {effectiveFrom ? `Changes apply from ${effectiveFrom} onward. Past dates keep the old schedule.` : 'Changes apply from today. Select a date to apply later.'}
            </p>
          </div>

          <button
            onClick={() => saveEditor(effectiveFrom)}
            className="w-full flex items-center justify-center gap-2 bg-[var(--marigold)] text-[var(--surface)] font-bold py-3.5 rounded-[var(--radius-md)] min-h-[52px] active:opacity-90 transition-opacity"
          >
            <Save className="w-4 h-4" />
            Save schedule
          </button>
        </div>
      </BottomSheet>

      {rowToDuplicate !== null && (
        <BottomSheet
          isOpen={rowToDuplicate !== null}
          onClose={() => setRowToDuplicate(null)}
          title="Duplicate to another day"
        >
          <div className="space-y-2">
            {DAYS.map((d) => (
              <button
                key={d}
                onClick={() => {
                  const source = editorRows[rowToDuplicate]
                  if (!source) return
                  const newRow = {
                    ...source,
                    id: undefined,
                    base_id: generateId(),
                    day_of_week: d,
                    effective_from: '',
                    effective_until: '',
                  }
                  setEditorRows((prev) => [...prev, newRow])
                  setRowToDuplicate(null)
                }}
                className="w-full text-left px-4 py-3 rounded-[var(--radius-md)] bg-[var(--surface)] border border-[var(--surface-border)] text-[var(--ink)] font-semibold min-h-[44px] active:bg-[var(--surface-border)] transition-colors"
              >
                {d}
              </button>
            ))}
          </div>
        </BottomSheet>
      )}
    </div>
  )
}
