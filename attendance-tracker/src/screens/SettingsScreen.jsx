import { useState, useEffect } from 'react'
import { LogOut, Bell, Moon, Target, Table2, Upload, Trash2, Sparkles } from 'lucide-react'
import BatchSelector from '../components/BatchSelector'
import { hasBackend, supabase } from '../lib/supabaseClient'
import { updateStudent, clearAllData } from '../lib/store'

export default function SettingsScreen({
  student,
  onEditTimetable,
  onReupload,
  onLogout,
}) {
  const [goal, setGoal] = useState(student?.attendance_goal_percent || 75)
  const [notifications, setNotifications] = useState(student?.notifications_enabled !== false)
  const [darkMode, setDarkMode] = useState(student?.theme === 'dark')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode)
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  const handleGoalChange = (val) => {
    const num = Number(val)
    setGoal(num)
    updateStudent({ attendance_goal_percent: num })
  }

  const handleBatchChange = (batch) => {
    updateStudent({ batch })
  }

  const handleNotifications = (enabled) => {
    setNotifications(enabled)
    updateStudent({ notifications_enabled: enabled })
  }

  const handleDarkMode = (enabled) => {
    setDarkMode(enabled)
    updateStudent({ theme: enabled ? 'dark' : 'light' })
  }

  const handleClearData = async () => {
    if (!confirm('Delete all attendance data and timetable? This cannot be undone.')) return

    if (hasBackend && supabase && student?.id) {
      try {
        // Prefer atomic RPC deletion when available.
        const { error: rpcError } = await supabase.rpc('delete_student_account')
        if (rpcError) throw rpcError
      } catch (err) {
        console.warn('atomic delete failed, falling back to individual deletes', err)
        await supabase.from('attendance_records').delete().eq('student_id', student.id)
        await supabase.from('timetable').delete().eq('student_id', student.id)
        await supabase.from('students').delete().eq('id', student.id)
      }
    }

    await clearAllData()
    onLogout()
  }

  const handleLogout = async () => {
    await onLogout()
  }

  return (
    <div className="space-y-4 pb-24">
      <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-lg)] p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-[var(--radius-md)] bg-[var(--marigold)]/15 flex items-center justify-center">
            <Target className="w-4 h-4 text-[var(--marigold-deep)]" />
          </div>
          <h2 className="font-heading font-bold text-lg text-[var(--ink)]">Attendance Goal</h2>
        </div>

        <input
          type="range"
          min="50"
          max="100"
          value={goal}
          onChange={(e) => handleGoalChange(e.target.value)}
          className="w-full mb-3 accent-[var(--marigold)]"
        />
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[var(--ink-soft)]">Minimum 50%</span>
          <span className="font-heading font-bold text-xl text-[var(--ink)]">{goal}%</span>
          <span className="text-xs font-bold text-[var(--ink-soft)]">Maximum 100%</span>
        </div>
      </div>

      <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-lg)] p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-[var(--radius-md)] bg-[var(--purple-soft)] flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-[var(--purple)]" />
          </div>
          <h2 className="font-heading font-bold text-lg text-[var(--ink)]">Batch</h2>
        </div>
        <BatchSelector value={student?.batch || 'ALL'} onChange={handleBatchChange} />
      </div>

      <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-lg)] p-5 space-y-5">
        <SettingRow
          icon={<Bell className="w-4 h-4 text-[var(--marigold-deep)]" />}
          label="Notifications"
          iconBg="bg-[var(--marigold)]/15"
        >
          <label className="switch">
            <input
              type="checkbox"
              checked={notifications}
              onChange={(e) => handleNotifications(e.target.checked)}
            />
            <span className="track" />
            <span className="thumb" />
          </label>
        </SettingRow>

        <SettingRow
          icon={<Moon className="w-4 h-4 text-[var(--purple)]" />}
          label="Dark Mode"
          iconBg="bg-[var(--purple-soft)]"
        >
          <label className="switch">
            <input
              type="checkbox"
              checked={darkMode}
              onChange={(e) => handleDarkMode(e.target.checked)}
            />
            <span className="track" />
            <span className="thumb" />
          </label>
        </SettingRow>
      </div>

      <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-lg)] p-2 space-y-1">
        <ActionButton onClick={onEditTimetable} icon={<Table2 className="w-4 h-4" />} label="Edit Timetable" />
        <ActionButton onClick={onReupload} icon={<Upload className="w-4 h-4" />} label="Re-upload Timetable" />
      </div>

      <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-lg)] p-2 space-y-1">
        <ActionButton
          onClick={handleClearData}
          icon={<Trash2 className="w-4 h-4" />}
          label="Clear All Data"
          danger
        />
        <ActionButton
          onClick={handleLogout}
          icon={<LogOut className="w-4 h-4" />}
          label="Log Out"
          danger
        />
      </div>

      <p className="text-center text-[10px] font-mono text-[var(--ink-soft)]">roll. Attendance v0.1.0</p>
    </div>
  )
}

function SettingRow({ icon, label, iconBg, children }) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className={`w-9 h-9 rounded-[var(--radius-md)] ${iconBg} flex items-center justify-center`}>{icon}</div>
        <span className="font-semibold text-[var(--ink)]">{label}</span>
      </div>
      {children}
    </div>
  )
}

function ActionButton({ onClick, icon, label, danger }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-3 rounded-[var(--radius-md)] text-left font-semibold min-h-[48px] transition-colors ${
        danger
          ? 'text-[var(--brick)] hover:bg-[var(--brick-soft)]'
          : 'text-[var(--ink)] hover:bg-[var(--paper)]'
      }`}
    >
      <span className={danger ? 'text-[var(--brick)]' : 'text-[var(--ink-soft)]'}>{icon}</span>
      {label}
    </button>
  )
}
