import { useMemo, useState } from 'react'
import { Calculator, Calendar, TrendingUp, AlertTriangle } from 'lucide-react'
import { calculateStats, updateStudent } from '../lib/store'
import { calculateBunkBudget } from '../lib/bunkCalculator'
import { predictScenarios, predictAttendance, simulateFullDayBunk, recoveryProjection } from '../lib/predictor'
import { toISODate, DAYS } from '../lib/helpers'

export default function BunkCalcScreen({ student, statsRefreshKey, onUpdateGoal }) {
  const [subject, setSubject] = useState('__overall__')
  const [target, setTarget] = useState(student?.attendance_goal_percent || 75)
  const [predictionDate, setPredictionDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() + 14)
    return toISODate(d)
  })
  const [customRate, setCustomRate] = useState(75)
  const [bunkDay, setBunkDay] = useState('Monday')
  const [activeSection, setActiveSection] = useState('budget')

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

  const subjectGoal = useMemo(() => {
    if (subject === '__overall__') return target
    return student?.subject_goals?.[subject] || student?.attendance_goal_percent || 75
  }, [subject, student, target])

  void statsRefreshKey
  const scenarios = useMemo(() => predictScenarios(predictionDate, student?.batch), [predictionDate, student?.batch])
  const recovery = useMemo(
    () => recoveryProjection(subject === '__overall__' ? target : subjectGoal, student?.batch),
    [subject, target, subjectGoal, student?.batch]
  )
  const bunkSimulation = useMemo(() => simulateFullDayBunk(bunkDay, student?.batch), [bunkDay, student?.batch])

  const customScenario = useMemo(
    () => predictAttendance(predictionDate, customRate / 100, student?.batch),
    [predictionDate, customRate, student?.batch]
  )

  const handleTargetChange = (value) => {
    const num = Math.min(100, Math.max(50, Number(value)))
    setTarget(Number.isNaN(num) ? 75 : num)
  }

  const handleSubjectGoalChange = (value) => {
    if (subject === '__overall__') return
    const num = Math.min(100, Math.max(50, Number(value)))
    const goals = { ...(student?.subject_goals || {}), [subject]: Number.isNaN(num) ? 75 : num }
    updateStudent({ subject_goals: goals })
  }

  const handleSetDefault = () => {
    onUpdateGoal(target)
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

        <div className="flex gap-1 bg-[var(--paper)] border border-[var(--surface-border)] rounded-full p-1 mb-5">
          {[
            { key: 'budget', label: 'Budget' },
            { key: 'predict', label: 'Predict' },
            { key: 'bunk', label: 'Bunk Day' },
          ].map((s) => (
            <button
              key={s.key}
              onClick={() => setActiveSection(s.key)}
              className={`flex-1 text-[11px] font-bold py-2 rounded-full transition-colors min-h-[36px] ${
                activeSection === s.key ? 'bg-[var(--ink)] text-[var(--surface)]' : 'text-[var(--ink-soft)]'
              }`}
            >
              {s.label}
            </button>
          ))}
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

        {activeSection === 'budget' && (
          <div className="space-y-5">
            <div>
              <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide mb-2">Target Attendance %</p>
              <input
                type="number"
                min={50}
                max={100}
                value={target}
                onChange={(e) => handleTargetChange(e.target.value)}
                className="w-full bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-4 py-3 text-center font-heading font-bold text-2xl text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)] min-h-[44px]"
              />
            </div>

            {subject !== '__overall__' && (
              <div>
                <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide mb-2">Goal for {label}</p>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={subjectGoal}
                  onChange={(e) => handleSubjectGoalChange(e.target.value)}
                  className="w-full bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-4 py-3 text-center font-heading font-bold text-2xl text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)] min-h-[44px]"
                />
              </div>
            )}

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

            {recovery.status !== 'no_data' && (
              <div className="bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] p-4 flex items-start gap-3">
                <TrendingUp className="w-5 h-5 text-[var(--marigold-deep)] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-[var(--ink)]">Recovery projection</p>
                  {recovery.status === 'above_target' ? (
                    <p className="text-xs text-[var(--ink-soft)] mt-0.5">You are already above the target. 🎉</p>
                  ) : (
                    <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                      Attend {recovery.needed} more consecutive classes
                      {recovery.weeks != null ? ` ≈ ${recovery.weeks} week${recovery.weeks === 1 ? '' : 's'} based on your timetable.` : ' to reach target.'}
                    </p>
                  )}
                </div>
              </div>
            )}

            <button
              onClick={handleSetDefault}
              className="w-full bg-[var(--marigold)] text-[var(--surface)] font-bold py-4 rounded-[var(--radius-md)] min-h-[56px] active:opacity-90 transition-opacity shadow-sm"
            >
              Set as my default goal
            </button>
          </div>
        )}

        {activeSection === 'predict' && (
          <div className="space-y-5">
            <div>
              <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide mb-2 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> Predict until
              </p>
              <input
                type="date"
                value={predictionDate}
                onChange={(e) => setPredictionDate(e.target.value)}
                className="w-full bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] px-4 py-3 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--marigold)] min-h-[44px]"
              />
            </div>

            <div className="space-y-3">
              <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Scenario projections</p>
              {scenarios.map((s) => {
                const color = s.overall.percentage >= target ? 'text-[var(--sage)]' : 'text-[var(--brick)]'
                return (
                  <div key={s.key} className="bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] p-3 flex items-center justify-between">
                    <span className="text-sm font-semibold text-[var(--ink)]">{s.label}</span>
                    <span className={`font-heading font-bold text-lg ${color}`}>{s.overall.percentage.toFixed(1)}%</span>
                  </div>
                )
              })}
            </div>

            <div className="space-y-3">
              <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Custom rate</p>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={customRate}
                  onChange={(e) => setCustomRate(Number(e.target.value))}
                  className="flex-1 accent-[var(--marigold)]"
                />
                <span className="font-heading font-bold text-lg text-[var(--ink)] w-16 text-right">{customRate}%</span>
              </div>
              {customScenario && (
                <div className="bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] p-3 flex items-center justify-between">
                  <span className="text-sm font-semibold text-[var(--ink)]">Custom projection</span>
                  <span
                    className={`font-heading font-bold text-lg ${
                      customScenario.overall.percentage >= target ? 'text-[var(--sage)]' : 'text-[var(--brick)]'
                    }`}
                  >
                    {customScenario.overall.percentage.toFixed(1)}%
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {activeSection === 'bunk' && (
          <div className="space-y-5">
            <div>
              <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide mb-2">Simulate skipping a full day</p>
              <div className="grid grid-cols-4 gap-2">
                {DAYS.map((d) => (
                  <button
                    key={d}
                    onClick={() => setBunkDay(d)}
                    className={`text-[11px] font-bold py-2 rounded-[var(--radius-md)] border min-h-[40px] transition-colors ${
                      bunkDay === d
                        ? 'bg-[var(--ink)] border-[var(--ink)] text-[var(--surface)]'
                        : 'bg-[var(--paper)] border-[var(--surface-border)] text-[var(--ink-soft)]'
                    }`}
                  >
                    {d.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            <div
              className={`rounded-[var(--radius-lg)] p-5 text-center border transition-colors ${
                bunkSimulation.missedLectures === 0
                  ? 'bg-[var(--slate-soft)] border-[var(--slate)]/20 text-[var(--slate)]'
                  : bunkSimulation.overall.percentage >= target
                    ? 'bg-[var(--sage-soft)] border-[var(--sage)]/20 text-[var(--sage)]'
                    : 'bg-[var(--brick-soft)] border-[var(--brick)]/20 text-[var(--brick)]'
              }`}
            >
              {bunkSimulation.missedLectures === 0 ? (
                <>
                  <AlertTriangle className="w-6 h-6 mx-auto mb-2" />
                  <p className="text-sm font-semibold">No scheduled classes on the next {bunkDay}.</p>
                </>
              ) : (
                <>
                  <p className="text-xs font-bold opacity-80 mb-1">
                    {bunkDay} bunk simulation: {bunkSimulation.missedLectures} lecture
                    {bunkSimulation.missedLectures === 1 ? '' : 's'} skipped
                  </p>
                  <p className="font-heading font-bold text-4xl mb-1">{bunkSimulation.overall.percentage.toFixed(2)}%</p>
                  <p className="text-sm font-semibold">
                    {bunkSimulation.overall.percentage >= target
                      ? 'Still above target'
                      : 'Would drop below target'}
                  </p>
                </>
              )}
            </div>

            {bunkSimulation.subjects.length > 0 && (
              <div className="space-y-2">
                <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide">Impact by subject</p>
                {bunkSimulation.subjects.map((s) => {
                  const impacted = s.eligible > stats.subjects.find((x) => x.subject_name === s.subject_name)?.eligible
                  if (!impacted) return null
                  return (
                    <div key={s.subject_name} className="flex items-center justify-between bg-[var(--paper)] border border-[var(--surface-border)] rounded-[var(--radius-md)] p-3">
                      <span className="text-sm font-semibold text-[var(--ink)] truncate max-w-[60%]">{s.subject_name}</span>
                      <span className={`font-heading font-bold ${s.percentage >= (student?.subject_goals?.[s.subject_name] || student?.attendance_goal_percent || 75) ? 'text-[var(--sage)]' : 'text-[var(--brick)]'}`}>
                        {s.percentage.toFixed(1)}%
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
