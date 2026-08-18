import { useMemo } from 'react'
import { Home, BarChart2, Calculator, Settings, Bell } from 'lucide-react'
import { calculateStats } from '../lib/store'

const TABS = [
  { key: 'home', label: 'Home', icon: Home },
  { key: 'stats', label: 'Stats', icon: BarChart2 },
  { key: 'bunk', label: 'Bunk Calc', icon: Calculator },
  { key: 'settings', label: 'Settings', icon: Settings },
]

export default function AppShell({ activeTab, onTabChange, children, student, statsRefreshKey }) {
  const overall = useMemo(() => {
    void statsRefreshKey
    return calculateStats(undefined, undefined, student?.batch).overall
  }, [statsRefreshKey, student?.batch])

  const goal = student?.attendance_goal_percent || 75
  const pct = overall.percentage
  const isGood = pct >= goal

  return (
    <div className="min-h-screen flex flex-col bg-[var(--paper)]">
      <header className="flex-shrink-0 px-5 pt-4 pb-3">
        <div className="flex items-center justify-between">
          <div className="font-heading font-bold text-[15px] tracking-[0.01em] text-[var(--ink)]">
            roll<span className="text-[var(--marigold)]">.</span>
          </div>
          <button
            type="button"
            aria-label="Notifications"
            className="w-9 h-9 rounded-[9px] border border-[var(--surface-border)] bg-[var(--surface)] flex items-center justify-center text-[var(--ink-soft)] hover:bg-[var(--surface-border)] transition-colors"
          >
            <Bell className="w-[15px] h-[15px]" />
          </button>
        </div>

        <div className="flex items-end justify-between mt-3">
          <div>
            <h1 className="font-heading font-semibold text-xl text-[var(--ink)]">
              Hi, {student?.full_name?.split(' ')[0] || 'Student'} 👋
            </h1>
            <div className="text-xs text-[var(--ink-soft)] mt-1">
              {student?.degree || 'B.Tech'} {student?.branch || 'CSE'} · {student?.semester ? `Sem ${student.semester}` : 'Sem 5'} ·{' '}
              {student?.batch === 'ALL' ? 'Entire Class' : student?.batch}
            </div>
          </div>
          <div
            className={`flex flex-col items-center leading-tight rounded-full px-3 py-2 font-mono font-bold text-sm ${
              isGood ? 'bg-[var(--sage-soft)] text-[var(--sage)]' : 'bg-[var(--brick-soft)] text-[var(--brick)]'
            }`}
          >
            <span>{pct.toFixed(1)}%</span>
            <span className="font-sans font-semibold text-[9px] tracking-wide mt-0.5 opacity-80">vs {goal}% goal</span>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto no-scrollbar px-5 pt-1 pb-28">
        {children}
      </main>

      <nav
        className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-[var(--surface)] border-t border-[var(--surface-border)] flex justify-around pt-2 z-20"
        style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom))' }}
      >
        {TABS.map(({ key, label, icon: Icon }) => {
          const isActive = activeTab === key
          return (
            <button
              key={key}
              aria-label={label}
              onClick={() => onTabChange(key)}
              className={`flex-1 flex flex-col items-center gap-1 py-2 min-h-[44px] transition-colors ${
                isActive ? 'text-[var(--marigold-deep)]' : 'text-[var(--ink-soft)]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 2} />
              <span className="text-[10px] font-bold">{label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
