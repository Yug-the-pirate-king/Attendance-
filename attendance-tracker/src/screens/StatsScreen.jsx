import { useMemo, useState } from 'react'
import { Download, Share2, ChevronDown, ChevronUp, Plus, FileText, Trash2, Pencil, Target, Award } from 'lucide-react'
import { calculateStats, exportAttendanceCSV, getSummaries, removeSummary } from '../lib/store'
import ManualSummaryModal from '../components/ManualSummaryModal'

const TABS = ['Overview', 'Subjects', 'Summaries']

export default function StatsScreen({ student, statsRefreshKey }) {
  const [tab, setTab] = useState('Overview')
  const [expanded, setExpanded] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingSummary, setEditingSummary] = useState(null)
  const [summariesRefresh, setSummariesRefresh] = useState(0)

  const stats = useMemo(() => {
    void statsRefreshKey
    return calculateStats(undefined, undefined, student?.batch)
  }, [student?.batch, statsRefreshKey])

  const summaries = useMemo(() => {
    void summariesRefresh
    void statsRefreshKey
    return getSummaries()
  }, [summariesRefresh, statsRefreshKey])

  const overall = stats.overall
  const goal = student?.attendance_goal_percent || 75

  const subjectsMeetingGoal = useMemo(() => {
    return stats.subjects.filter((s) => {
      const subjectGoal = student?.subject_goals?.[s.subject_name] || goal
      return s.percentage >= subjectGoal
    }).length
  }, [stats.subjects, student?.subject_goals, goal])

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

  const openAdd = () => {
    setEditingSummary(null)
    setModalOpen(true)
  }

  const openEdit = (summary) => {
    setEditingSummary(summary)
    setModalOpen(true)
  }

  const handleDelete = (id) => {
    if (confirm('Delete this summary?')) {
      removeSummary(id)
      setSummariesRefresh((n) => n + 1)
    }
  }

  const handleSaved = () => {
    setSummariesRefresh((n) => n + 1)
  }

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

          {overall.weightedPercentage != null && overall.weightedPercentage !== overall.percentage && (
            <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-lg)] p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-[var(--radius-md)] bg-[var(--purple-soft)] flex items-center justify-center">
                  <Award className="w-4 h-4 text-[var(--purple)]" />
                </div>
                <div>
                  <p className="font-heading font-semibold text-[var(--ink)]">Weighted attendance</p>
                  <p className="text-xs text-[var(--ink-soft)]">By subject credits</p>
                </div>
              </div>
              <span className="font-heading font-bold text-xl text-[var(--ink)]">{overall.weightedPercentage.toFixed(1)}%</span>
            </div>
          )}

          <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-lg)] p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[var(--radius-md)] bg-[var(--sage-soft)] flex items-center justify-center">
                <Target className="w-4 h-4 text-[var(--sage)]" />
              </div>
              <div>
                <p className="font-heading font-semibold text-[var(--ink)]">Goal progress</p>
                <p className="text-xs text-[var(--ink-soft)]">{subjectsMeetingGoal}/{stats.subjects.length || 0} subjects meeting goal</p>
              </div>
            </div>
            <span className="font-heading font-bold text-xl text-[var(--sage)]">{subjectsMeetingGoal}</span>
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
                          subj.percentage >= (student?.subject_goals?.[subj.subject_name] || goal)
                            ? 'text-[var(--sage)]'
                            : 'text-[var(--brick)]'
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
                    {subj.credits > 1 && <span className="ml-1 text-[var(--purple)]">• {subj.credits} credits</span>}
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

      {tab === 'Summaries' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-heading font-bold text-lg text-[var(--ink)]">Manual Summaries</h2>
            <button
              onClick={openAdd}
              className="flex items-center gap-1.5 px-3 py-2 rounded-[var(--radius-md)] bg-[var(--ink)] text-[var(--surface)] text-xs font-bold hover:opacity-90 active:scale-95 transition-transform"
            >
              <Plus className="w-4 h-4" /> Add
            </button>
          </div>

          {summaries.length === 0 ? (
            <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-lg)] p-8 text-center space-y-3">
              <FileText className="w-10 h-10 text-[var(--ink-soft)] mx-auto" />
              <p className="text-sm text-[var(--ink-soft)]">No manual summaries yet.</p>
              <p className="text-xs text-[var(--ink-soft)]">Use summaries for historical periods or bulk entries.</p>
              <button
                onClick={openAdd}
                className="text-sm font-bold text-[var(--marigold)] hover:underline"
              >
                Add your first summary
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {summaries.map((s) => (
                <div
                  key={s.id}
                  className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-md)] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-heading font-semibold text-[var(--ink)] truncate">
                        {s.subject_name || s.subject_code || 'Overall attendance'}
                      </p>
                      {(s.subject_name && s.subject_code) && (
                        <p className="text-xs text-[var(--ink-soft)]">{s.subject_code}</p>
                      )}
                      <p className="text-[11px] text-[var(--ink-soft)] mt-1">
                        {s.start_date} → {s.end_date}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => openEdit(s)}
                        className="p-2 rounded-[var(--radius-md)] text-[var(--ink-soft)] hover:bg-[var(--paper)]"
                        aria-label="Edit summary"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(s.id)}
                        className="p-2 rounded-[var(--radius-md)] text-[var(--brick)] hover:bg-[var(--brick-soft)]"
                        aria-label="Delete summary"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 mt-3 text-center">
                    <MiniBox value={s.attended} label="Attended" tone="sage" />
                    <MiniBox value={s.not_attended || Math.max(0, s.eligible - s.attended - s.cancelled)} label="Missed" tone="brick" />
                    <MiniBox value={s.cancelled} label="Cancelled" tone="slate" />
                    <MiniBox value={s.eligible} label="Total" tone="ink" />
                  </div>
                  {s.notes && <p className="text-xs text-[var(--ink-soft)] mt-2 italic">{s.notes}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ManualSummaryModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        summary={editingSummary}
        onSaved={handleSaved}
      />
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
    ink: 'bg-[var(--paper)] text-[var(--ink)]',
  }
  return (
    <div className={`rounded-xl p-2 ${map[tone]}`}>
      <p className="text-[10px] font-bold opacity-80 uppercase tracking-wide">{label}</p>
      <p className="font-heading font-bold text-lg">{value}</p>
    </div>
  )
}
