import { useMemo, useState } from 'react'
import { Calculator } from 'lucide-react'
import { calculateStats } from '../lib/store'
import { calculateBunkBudget } from '../lib/bunkCalculator'

export default function BunkCalcScreen({ student, statsRefreshKey, onUpdateGoal }) {
  const [subject, setSubject] = useState('__overall__')
  const [target, setTarget] = useState(student?.attendance_goal_percent || 75)

  const stats = useMemo(() => {
    void statsRefreshKey
    return calculateStats(undefined, undefined, student?.batch)
  }, [student?.batch, statsRefreshKey])

  const subjectOptions = useMemo(() => {
    return [
      { value: '__overall__', label: 'Overall' },
      ...stats.subjects.map((s) => ({ value: s.subject_name, label: s.subject_name })),
    ]
  }, [stats])

  const { attended, eligible, label } = useMemo(() => {
    if (subject === '__overall__') {
      return { attended: stats.overall.attended, eligible: stats.overall.eligible, label: 'Overall' }
    }
    const s = stats.subjects.find((x) => x.subject_name === subject)
    return { attended: s?.attended || 0, eligible: s?.eligible || 0, label: s?.subject_name || 'Subject' }
  }, [subject, stats])

  const result = useMemo(() => calculateBunkBudget(attended, eligible, target), [attended, eligible, target])

  const handleTargetChange = (value) => {
    const num = Math.min(100, Math.max(50, Number(value)))
    setTarget(Number.isNaN(num) ? 75 : num)
  }

  return (
    <div className="space-y-4 pb-24">
      <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-lg)] p-5">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-11 h-11 rounded-[var(--radius-md)] bg-[var(--marigold)]/15 flex items-center justify-center shrink-0">
            <Calculator className="w-5 h-5 text-[var(--marigold-deep)]" />
          </div>
          <div>
            <h1 className="font-heading font-bold text-xl text-[var(--ink)]">Bunk Calculator</h1>
            <p className="text-xs text-[var(--ink-soft)] mt-0.5">Can you skip the next class and still stay above target?</p>
          </div>
        </div>

        <div className="mb-5">
          <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide mb-2">Subject</p>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {subjectOptions.map((opt) => {
              const active = subject === opt.value
              return (
                <button
                  key={opt.value}
                  onClick={() => setSubject(opt.value)}
                  className={`flex-shrink-0 px-3 py-2 rounded-full text-xs font-bold border transition-all whitespace-nowrap min-h-[36px] ${
                    active
                      ? 'bg-[var(--ink)] border-[var(--ink)] text-[var(--surface)]'
                      : 'bg-[var(--paper)] border-[var(--surface-border)] text-[var(--ink-soft)]'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="mb-5">
          <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide mb-2">Target Attendance %</p>
          <div className="flex items-center gap-3">
            <input
              type="number"
              min={50}
              max={100}
              value={target}
              onChange={(e) => handleTargetChange(e.target.value)}
              className="flex-1 bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-4 py-3 text-center font-heading font-bold text-2xl text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)] min-h-[44px]"
            />
          </div>
        </div>

        <div
          className={`rounded-[var(--radius-lg)] p-5 text-center border transition-colors ${
            result.status === 'safe'
              ? 'bg-[var(--sage-soft)] border-[var(--sage)]/20 text-[var(--sage)]'
              : result.status === 'no_data'
                ? 'bg-[var(--slate-soft)] border-[var(--slate)]/20 text-[var(--slate)]'
                : 'bg-[var(--brick-soft)] border-[var(--brick)]/20 text-[var(--brick)]'
          }`}
        >
          <p className="text-xs font-bold opacity-80 mb-1">
            {label}: {result.status === 'no_data' ? 'No data yet' : `${result.currentPercent.toFixed(2)}%`}
          </p>
          {result.status !== 'no_data' && (
            <>
              <p className="font-heading font-bold text-5xl mb-1">{result.value}</p>
              <p className="text-sm font-semibold">
                {result.status === 'safe' ? 'more classes you can skip' : 'consecutive classes you must attend'}
              </p>
            </>
          )}
          {result.status === 'no_data' && (
            <p className="text-sm font-semibold">Start marking attendance to see your bunk budget.</p>
          )}
        </div>
      </div>

      <button
        onClick={() => onUpdateGoal(target)}
        className="w-full bg-[var(--marigold)] text-[var(--surface)] font-bold py-4 rounded-[var(--radius-md)] min-h-[56px] active:opacity-90 transition-opacity shadow-sm"
      >
        Set as my default goal
      </button>
    </div>
  )
}
