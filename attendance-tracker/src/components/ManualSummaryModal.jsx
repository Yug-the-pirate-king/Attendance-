import { useState, useMemo, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Calendar, BookOpen, Hash, FileText, AlertCircle } from 'lucide-react'
import { addSummary, removeSummary } from '../lib/store'

export default function ManualSummaryModal({ isOpen, onClose, summary, onSaved }) {
  const [form, setForm] = useState({
    start_date: '',
    end_date: '',
    subject_name: '',
    subject_code: '',
    attended: '',
    eligible: '',
    not_attended: '',
    cancelled: '',
    notes: '',
  })
  const [errors, setErrors] = useState([])
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isOpen) {
      setForm({
        start_date: '',
        end_date: '',
        subject_name: '',
        subject_code: '',
        attended: '',
        eligible: '',
        not_attended: '',
        cancelled: '',
        notes: '',
      })
      setErrors([])
      return
    }
    if (summary) {
      setForm({
        start_date: summary.start_date || '',
        end_date: summary.end_date || '',
        subject_name: summary.subject_name || '',
        subject_code: summary.subject_code || '',
        attended: summary.attended ?? '',
        eligible: summary.eligible ?? '',
        not_attended: summary.not_attended ?? '',
        cancelled: summary.cancelled ?? '',
        notes: summary.notes || '',
      })
    }
  }, [isOpen, summary])

  const handleNumberChange = (field) => (e) => {
    const value = e.target.value
    if (value === '' || /^\d*$/.test(value)) {
      setForm((prev) => ({ ...prev, [field]: value }))
    }
  }

  const handleSubmit = () => {
    setErrors([])
    const nextErrors = []
    const attended = Number(form.attended) || 0
    const eligible = Number(form.eligible) || 0
    const notAttended = form.not_attended === '' ? null : Number(form.not_attended) || 0
    const cancelled = Number(form.cancelled) || 0

    if (!form.start_date) nextErrors.push('Start date is required.')
    if (!form.end_date) nextErrors.push('End date is required.')
    if (form.start_date && form.end_date && form.start_date > form.end_date) {
      nextErrors.push('Start date cannot be after end date.')
    }
    if (eligible <= 0) nextErrors.push('Total eligible lectures must be greater than 0.')
    if (attended + notAttended + cancelled > eligible) {
      nextErrors.push('Attended + missed + cancelled cannot exceed total eligible lectures.')
    }

    if (nextErrors.length) {
      setErrors(nextErrors)
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        id: summary?.id || undefined,
        start_date: form.start_date,
        end_date: form.end_date,
        subject_name: form.subject_name.trim(),
        subject_code: form.subject_code.trim().toUpperCase(),
        attended,
        eligible,
        not_attended: notAttended,
        cancelled,
        notes: form.notes.trim(),
      }
      addSummary(payload)
      onSaved?.()
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = () => {
    if (!summary?.id) return
    if (confirm('Delete this summary? This cannot be undone.')) {
      removeSummary(summary.id)
      onSaved?.()
      onClose()
    }
  }

  const derivedMissed = useMemo(() => {
    const eligible = Number(form.eligible) || 0
    const attended = Number(form.attended) || 0
    const cancelled = Number(form.cancelled) || 0
    const entered = Number(form.not_attended) || 0
    const auto = Math.max(0, eligible - attended - cancelled)
    return form.not_attended === '' ? auto : entered
  }, [form.eligible, form.attended, form.cancelled, form.not_attended])

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 z-40"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ type: 'spring', damping: 25, stiffness: 320 }}
            className="fixed inset-0 m-auto z-50 max-w-md max-h-[90vh] h-fit bg-[var(--surface)] rounded-[var(--radius-lg)] shadow-xl border border-[var(--surface-border)] overflow-hidden flex flex-col"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--surface-border)]">
              <h2 className="font-heading font-bold text-lg text-[var(--ink)]">
                {summary ? 'Edit Summary' : 'Add Manual Summary'}
              </h2>
              <button
                onClick={onClose}
                className="p-2 rounded-full hover:bg-[var(--paper)] text-[var(--ink-soft)]"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-4 space-y-4">
              {errors.length > 0 && (
                <div className="bg-[var(--brick-soft)] border border-[var(--brick)]/20 rounded-[var(--radius-md)] p-3 flex gap-3">
                  <AlertCircle className="w-5 h-5 text-[var(--brick)] shrink-0" />
                  <ul className="text-sm text-[var(--brick)] space-y-1">
                    {errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-soft)] uppercase tracking-wide flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> Start Date
                  </span>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm((prev) => ({ ...prev, start_date: e.target.value }))}
                    className="w-full bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-3 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-soft)] uppercase tracking-wide flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> End Date
                  </span>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm((prev) => ({ ...prev, end_date: e.target.value }))}
                    className="w-full bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-3 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)]"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-[11px] font-bold text-[var(--ink-soft)] uppercase tracking-wide flex items-center gap-1">
                  <BookOpen className="w-3.5 h-3.5" /> Subject Name
                </span>
                <input
                  type="text"
                  value={form.subject_name}
                  onChange={(e) => setForm((prev) => ({ ...prev, subject_name: e.target.value }))}
                  placeholder="Leave blank to apply to overall attendance only"
                  className="w-full bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-3 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-soft)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--marigold)]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-[11px] font-bold text-[var(--ink-soft)] uppercase tracking-wide flex items-center gap-1">
                  <Hash className="w-3.5 h-3.5" /> Subject Code
                </span>
                <input
                  type="text"
                  value={form.subject_code}
                  onChange={(e) => setForm((prev) => ({ ...prev, subject_code: e.target.value }))}
                  placeholder="e.g. CS101"
                  className="w-full bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-3 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-soft)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--marigold)]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Attended</span>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={form.attended}
                    onChange={handleNumberChange('attended')}
                    className="w-full bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-3 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Total Eligible</span>
                  <input
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={form.eligible}
                    onChange={handleNumberChange('eligible')}
                    className="w-full bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-3 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Missed</span>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={form.not_attended}
                    onChange={handleNumberChange('not_attended')}
                    placeholder={derivedMissed}
                    className="w-full bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-3 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Cancelled</span>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={form.cancelled}
                    onChange={handleNumberChange('cancelled')}
                    className="w-full bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-3 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)]"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-[11px] font-bold text-[var(--ink-soft)] uppercase tracking-wide flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" /> Notes
                </span>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                  rows={2}
                  className="w-full bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-3 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-soft)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--marigold)] resize-none"
                />
              </label>

              <p className="text-xs text-[var(--ink-soft)] leading-relaxed">
                Manual summaries override daily attendance records within the selected date range for this subject. Leave
                subject fields blank to apply the summary to overall attendance only.
              </p>
            </div>

            <div className="p-4 border-t border-[var(--surface-border)] grid grid-cols-[1fr_auto] gap-3 items-center">
              {summary?.id ? (
                <button
                  onClick={handleDelete}
                  className="text-sm font-bold text-[var(--brick)] px-3 py-2.5 rounded-[var(--radius-md)] hover:bg-[var(--brick-soft)] transition-colors"
                >
                  Delete
                </button>
              ) : (
                <div />
              )}
              <div className="flex gap-3">
                <button
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-[var(--radius-md)] text-sm font-bold text-[var(--ink-soft)] hover:bg-[var(--paper)] transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="px-4 py-2.5 rounded-[var(--radius-md)] bg-[var(--ink)] text-[var(--surface)] text-sm font-bold hover:opacity-90 active:scale-95 transition-transform disabled:opacity-50"
                >
                  {summary ? 'Save Changes' : 'Add Summary'}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
