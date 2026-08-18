import { useState } from 'react'
import { Trash2, Plus, Save } from 'lucide-react'
import { DAYS } from '../lib/helpers'
import { setTimetable, updateStudent } from '../lib/store'

const EMPTY_ROW = {
  day_of_week: 'Monday',
  subject_name: '',
  subject_code: '',
  teacher_name: '',
  room_number: '',
  start_time: '09:00',
  end_time: '10:00',
  batch: 'ALL',
  credits: 1,
}

const inputClass =
  'w-full mt-1 bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-sm)] px-3 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)]'

const selectClass =
  'w-full mt-1 bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-sm)] px-2 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)]'

export default function TimetablePreviewScreen({ initialRows = [], onSaved }) {
  const [rows, setRows] = useState(initialRows.length > 0 ? initialRows : [{ ...EMPTY_ROW }])

  const updateRow = (index, field, value) => {
    setRows((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], [field]: value }
      return next
    })
  }

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { ...EMPTY_ROW, day_of_week: prev[prev.length - 1]?.day_of_week || 'Monday' },
    ])
  }

  const deleteRow = (index) => {
    setRows((prev) => prev.filter((_, i) => i !== index))
  }

  const handleSave = () => {
    const validRows = rows.filter((r) => r.subject_name.trim() && r.start_time && r.end_time)
    setTimetable(validRows)
    updateStudent({ onboarding_complete: true })
    onSaved()
  }

  return (
    <div className="min-h-svh flex flex-col bg-[var(--paper)]">
      <div className="px-4 pt-6 pb-3 bg-[var(--surface)] border-b border-[var(--surface-border)] sticky top-0 z-10">
        <h1 className="font-heading font-bold text-xl text-[var(--ink)] mb-1">Preview {'&'} Edit Timetable</h1>
        <p className="text-xs text-[var(--ink-soft)]">Correct any mistakes before saving.</p>
      </div>

      <div className="flex-1 px-4 py-4 space-y-3">
        {rows.map((row, i) => (
          <div
            key={i}
            className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-md)] p-4"
          >
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Day</label>
                <select
                  value={row.day_of_week}
                  onChange={(e) => updateRow(i, 'day_of_week', e.target.value)}
                  className={selectClass}
                >
                  {DAYS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Batch</label>
                <select
                  value={row.batch}
                  onChange={(e) => updateRow(i, 'batch', e.target.value)}
                  className={selectClass}
                >
                  <option value="ALL">ALL</option>
                  <option value="Batch 1">Batch 1</option>
                  <option value="Batch 2">Batch 2</option>
                </select>
              </div>
            </div>

            <div className="mb-3">
              <label className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Subject</label>
              <input
                type="text"
                value={row.subject_name}
                onChange={(e) => updateRow(i, 'subject_name', e.target.value)}
                placeholder="e.g. Data Structures"
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Code</label>
                <input
                  type="text"
                  value={row.subject_code}
                  onChange={(e) => updateRow(i, 'subject_code', e.target.value)}
                  placeholder="CS201"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Teacher</label>
                <input
                  type="text"
                  value={row.teacher_name}
                  onChange={(e) => updateRow(i, 'teacher_name', e.target.value)}
                  placeholder="Prof. Name"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="mb-3">
              <label className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Room / Lab</label>
              <input
                type="text"
                value={row.room_number}
                onChange={(e) => updateRow(i, 'room_number', e.target.value)}
                placeholder="Lab 3"
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Start</label>
                <input
                  type="time"
                  value={row.start_time}
                  onChange={(e) => updateRow(i, 'start_time', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">End</label>
                <input
                  type="time"
                  value={row.end_time}
                  onChange={(e) => updateRow(i, 'end_time', e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="mb-3">
              <label className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Credits (weight)</label>
              <input
                type="number"
                min={1}
                max={20}
                value={row.credits}
                onChange={(e) => {
                  const val = Number(e.target.value)
                  updateRow(i, 'credits', val > 0 ? val : 1)
                }}
                className={inputClass}
              />
            </div>

            <button
              onClick={() => deleteRow(i)}
              className="w-full flex items-center justify-center gap-2 text-[var(--brick)] font-semibold py-2.5 rounded-[var(--radius-sm)] hover:bg-[var(--brick-soft)] min-h-[44px] transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete row
            </button>
          </div>
        ))}

        <button
          onClick={addRow}
          className="w-full flex items-center justify-center gap-2 bg-[var(--surface)] border border-dashed border-[var(--surface-border)] text-[var(--ink-soft)] font-bold py-4 rounded-[var(--radius-md)] min-h-[56px] active:bg-[var(--paper)] transition-colors"
        >
          <Plus className="w-5 h-5" />
          Add Lecture
        </button>
      </div>

      <div
        className="sticky bottom-0 bg-[var(--surface)] border-t border-[var(--surface-border)] p-4"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      >
        <button
          onClick={handleSave}
          className="w-full flex items-center justify-center gap-2 bg-[var(--marigold)] text-[var(--surface)] font-bold py-4 rounded-[var(--radius-md)] min-h-[56px] active:opacity-90 transition-opacity"
        >
          <Save className="w-5 h-5" />
          Save Timetable
        </button>
      </div>
    </div>
  )
}
