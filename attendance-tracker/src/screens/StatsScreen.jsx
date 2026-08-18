import { useMemo, useState } from 'react'
import { Download, Share2, ChevronDown, ChevronUp } from 'lucide-react'
import { calculateStats, exportAttendanceCSV } from '../lib/store'

const TABS = ['Overview', 'Subjects']

export default function StatsScreen({ student, statsRefreshKey }) {
  const [tab, setTab] = useState('Overview')
  const [expanded, setExpanded] = useState(null)
  const stats = useMemo(() => {
    void statsRefreshKey
    return calculateStats(undefined, undefined, student?.batch)
  }, [student?.batch, statsRefreshKey])

  const overall = stats.overall
  const goal = student?.attendance_goal_percent || 75

  const handleExport = () => {
    const csv = exportAttendanceCSV()
    if (!csv) return alert('No attendance records to export yet.')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `attendance-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleShare = () => {
    const text = `My overall attendance is ${overall.percentage.toFixed(2)}% (${overall.attended}/${overall.eligible}).`
    if (navigator.share) {
      navigator.share({ title: 'My Attendance', text })
    } else {
      navigator.clipboard.writeText(text)
      alert('Copied to clipboard!')
    }
  }

  const ringColor = overall.percentage >= goal ? 'var(--sage)' : 'var(--brick)'

  return (
    <div className="space-y-4 pb-24">
      {/* Segmented control */}
      <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-full p-1 flex">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 text-xs font-bold py-2 rounded-full transition-colors min-h-[36px] ${
              tab === t ? 'bg-[var(--ink)] text-[var(--surface)]' : 'text-[var(--ink-soft)]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'Overview' && (
        <>
          <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-lg)] p-6 text-center">
            <p className="font-mono text-xs font-semibold text-[var(--ink-soft)] uppercase tracking-wide mb-4">
              Overall Attendance
            </p>

            <div className="relative inline-flex items-center justify-center w-44 h-44 mb-4">
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background: `conic-gradient(${ringColor} 0% ${overall.percentage}%, var(--surface-border) ${overall.percentage}% 100%)`,
                  WebkitMask: 'radial-gradient(transparent 60%, black 62%)',
                  mask: 'radial-gradient(transparent 60%, black 62%)',
                }}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-heading font-bold text-4xl text-[var(--ink)]">{overall.percentage.toFixed(1)}%</span>
                <span className="text-xs font-medium text-[var(--ink-soft)] mt-1">Goal {goal}%</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <StatPill value={overall.attended} label="Attended" color="var(--sage)" />
              <StatPill value={overall.eligible} label="Total Lectures" color="var(--ink)" />
              <StatPill value={overall.notAttended} label="Missed" color="var(--brick)" />
              <StatPill value={overall.cancelled} label="Cancelled" color="var(--slate)" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleExport}
              className="flex items-center justify-center gap-2 bg-[var(--surface)] border border-[var(--surface-border)] text-[var(--ink)] font-bold py-3.5 rounded-[var(--radius-md)] min-h-[48px] active:scale-95 transition-transform"
            >
              <Download className="w-4 h-4 text-[var(--marigold)]" />
              Export CSV
            </button>
            <button
              onClick={handleShare}
              className="flex items-center justify-center gap-2 bg-[var(--surface)] border border-[var(--surface-border)] text-[var(--ink)] font-bold py-3.5 rounded-[var(--radius-md)] min-h-[48px] active:scale-95 transition-transform"
            >
              <Share2 className="w-4 h-4 text-[var(--purple)]" />
              Share
            </button>
          </div>
        </>
      )}

      {tab === 'Subjects' && (
        <div className="space-y-3">
          <h2 className="font-heading font-bold text-lg text-[var(--ink)] mb-3">Subject-wise</h2>
          {stats.subjects.length === 0 && (
            <p className="text-center text-sm text-[var(--ink-soft)] py-12">No attendance data yet.</p>
          )}
          {stats.subjects.map((subj) => {
            const isOpen = expanded === subj.subject_name
            const pct = subj.eligible > 0 ? (subj.attended / subj.eligible) * 100 : 0
            const missPct = subj.eligible > 0 ? (subj.notAttended / subj.eligible) * 100 : 0
            const cancelPct = subj.eligible > 0 ? (subj.cancelled / subj.eligible) * 100 : 0

            return (
              <div
                key={subj.subject_name}
                className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-md)] overflow-hidden"
              >
                <button
                  onClick={() => setExpanded(isOpen ? null : subj.subject_name)}
                  className="w-full px-4 py-4 text-left"
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-heading font-semibold text-[var(--ink)]">{subj.subject_name}</p>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-sm font-bold ${
                          subj.percentage >= goal ? 'text-[var(--sage)]' : 'text-[var(--brick)]'
                        }`}
                      >
                        {subj.percentage.toFixed(1)}%
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[var(--ink-soft)]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--ink-soft)]" />
                      )}
                    </div>
                  </div>

                  <div className="h-2 w-full rounded-full bg-[var(--paper)] overflow-hidden flex">
                    <div style={{ width: `${pct}%` }} className="h-full bg-[var(--sage)]" />
                    <div style={{ width: `${missPct}%` }} className="h-full bg-[var(--brick)]" />
                    <div style={{ width: `${cancelPct}%` }} className="h-full bg-[var(--slate)]" />
                  </div>
                  <p className="text-[11px] font-mono text-[var(--ink-soft)] mt-1">
                    {subj.attended}/{subj.eligible} lectures
                  </p>
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 grid grid-cols-3 gap-2 text-center">
                    <MiniBox value={subj.attended} label="Attended" tone="sage" />
                    <MiniBox value={subj.notAttended} label="Missed" tone="brick" />
                    <MiniBox value={subj.cancelled} label="Cancelled" tone="slate" />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function StatPill({ value, label, color }) {
  return (
    <div className="bg-[var(--paper)] rounded-[var(--radius-md)] p-3 text-left">
      <div className="flex items-center gap-2 mb-1">
        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
        <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">{label}</p>
      </div>
      <p className="font-heading font-bold text-xl text-[var(--ink)]">{value}</p>
    </div>
  )
}

function MiniBox({ value, label, tone }) {
  const map = {
    sage: 'bg-[var(--sage-soft)] text-[var(--sage)]',
    brick: 'bg-[var(--brick-soft)] text-[var(--brick)]',
    slate: 'bg-[var(--slate-soft)] text-[var(--slate)]',
  }
  return (
    <div className={`rounded-xl p-2 ${map[tone]}`}>
      <p className="text-[10px] font-bold opacity-80 uppercase tracking-wide">{label}</p>
      <p className="font-heading font-bold text-lg">{value}</p>
    </div>
  )
}
