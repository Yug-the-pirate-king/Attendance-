import { useState, useEffect } from 'react'
import AppShell from './components/AppShell'
import AuthScreen from './screens/AuthScreen'
import BatchOnboarding from './screens/BatchOnboarding'
import HomeScreen from './screens/HomeScreen'
import StatsScreen from './screens/StatsScreen'
import BunkCalcScreen from './screens/BunkCalcScreen'
import SettingsScreen from './screens/SettingsScreen'
import TimetablePreviewScreen from './screens/TimetablePreviewScreen'
import { hasBackend, supabase } from './lib/supabaseClient'
import {
  getStudent,
  setStudent,
  updateStudent,
  saveStudentProfile,
  getTimetable,
  importSeedData,
  setCurrentUserId,
  syncFromSupabase,
  migrateLocalDataToSupabase,
  runMigrations,
  processPendingSync,
} from './lib/store'
import seedTimetable from './data/seedTimetable.json'
import seedAttendance from './data/seedAttendance.json'

export default function App() {
  const [student, setStudentState] = useState(getStudent())
  const [activeTab, setActiveTab] = useState('home')
  const [statsRefreshKey, setStatsRefreshKey] = useState(0)
  const [dataVersion, setDataVersion] = useState(0)
  const [session, setSession] = useState(hasBackend ? undefined : { user: null })
  const [authReady, setAuthReady] = useState(!hasBackend)
  const [onboardingStep, setOnboardingStep] = useState(() => {
    const s = getStudent()
    if (!s) return 'auth'
    if (!s.batch || !s.roll_number) return 'batch'
    return 'home'
  })
  const [timetableDraft, setTimetableDraft] = useState([])

  // Run local schema migrations once on boot before anything else reads stores.
  useEffect(() => {
    runMigrations()
  }, [])

  // Retry any queued remote writes when the browser comes back online.
  useEffect(() => {
    const handleOnline = () => {
      if (hasBackend) processPendingSync().catch((err) => console.error('pending sync failed', err))
    }
    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [])

  // Auth state listener + initial session check
  useEffect(() => {
    if (!hasBackend || !supabase) {
      setAuthReady(true)
      return
    }

    let mounted = true

    const sessionTimeout = setTimeout(() => {
      if (!mounted || authReady) return
      console.warn('Supabase session check timed out; continuing offline.')
      setAuthReady(true)
    }, 3000)

    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      clearTimeout(sessionTimeout)
      if (!mounted) return
      setSession(initialSession)
      handleAuthSession(initialSession)
      setAuthReady(true)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return
      setSession(newSession)
      handleAuthSession(newSession)
    })

    return () => {
      mounted = false
      clearTimeout(sessionTimeout)
      listener?.subscription?.unsubscribe()
    }
  }, [authReady])

  const handleAuthSession = async (activeSession) => {
    const user = activeSession?.user
    if (!user) {
      setCurrentUserId(null)
      return
    }

    setCurrentUserId(user.id)

    // Sync remote profile/timetable/records into localStorage cache.
    await syncFromSupabase(user.id)

    // Retry any writes that failed while offline.
    await processPendingSync()

    // Now read the synced local profile.
    let localStudent = getStudent()

    // If no profile exists yet, create a fresh one for first-time sign-in.
    const needsProfile = !localStudent || localStudent.id !== user.id
    if (needsProfile) {
      const profile = {
        id: user.id,
        email: user.email || '',
        full_name: user.user_metadata?.full_name || user.user_metadata?.name || 'Student',
        avatar_url: user.user_metadata?.avatar_url || user.user_metadata?.picture || '',
        batch: '',
        roll_number: '',
        attendance_goal_percent: 75,
        notifications_enabled: true,
        theme: 'light',
        onboarding_complete: false,
      }
      setStudent(profile)
      localStudent = profile
    }

    // One-time migration prompt: if local data exists but has not been synced yet.
    const syncedAt = localStorage.getItem('att_remote_synced')
    const hasLocalData = getTimetable().length > 0 || getStudent()
    if (!syncedAt && hasLocalData) {
      const migrate = window.confirm(
        'Sync your existing attendance data to the cloud? This lets you access it on any device.'
      )
      if (migrate) {
        await migrateLocalDataToSupabase(user.id)
      }
      localStorage.setItem('att_remote_synced', new Date().toISOString())
    }

    setStudentState(localStudent)
    updateOnboardingStep(localStudent)

    // Seed real college timetable + past attendance on first ever load.
    await importSeedData(seedTimetable, seedAttendance)
    setDataVersion((v) => v + 1)
  }

  const updateOnboardingStep = (s) => {
    if (!s) {
      setOnboardingStep('auth')
    } else if (!s.batch || !s.roll_number) {
      setOnboardingStep('batch')
    } else {
      setOnboardingStep('home')
    }
  }

  useEffect(() => {
    setStudentState(getStudent())
  }, [onboardingStep, activeTab])

  useEffect(() => {
    // Seed the real college timetable + past attendance on first ever load.
    // When backend is on, this runs after the auth session is handled.
    if (!hasBackend) {
      importSeedData(seedTimetable, seedAttendance).then(() => setDataVersion((v) => v + 1))
    }
  }, [])

  const handleAuthenticated = (s) => {
    setStudentState(s)
    setOnboardingStep('batch')
  }

  const handleBatchNext = async () => {
    // Auto-import the real college timetable and skip the manual setup screen.
    await importSeedData(seedTimetable, seedAttendance)
    setDataVersion((v) => v + 1)
    const profile = updateStudent({ onboarding_complete: true })
    if (hasBackend && profile) {
      await saveStudentProfile(profile)
    }
    setOnboardingStep('home')
  }

  const handleTimetableSaved = () => {
    setOnboardingStep('home')
  }

  const handleLogout = async () => {
    if (hasBackend && supabase) {
      await supabase.auth.signOut()
    }
    setStudent({
      ...student,
      onboarding_complete: false,
    })
    setCurrentUserId(null)
    setActiveTab('home')
    setOnboardingStep('auth')
  }

  // Show a minimal loading state while we check the Supabase session.
  if (hasBackend && !authReady) {
    return (
      <div className="min-h-svh flex items-center justify-center bg-[var(--paper)]">
        <div className="w-10 h-10 border-4 border-[var(--surface-border)] border-t-[var(--marigold)] rounded-full animate-spin" />
      </div>
    )
  }

  // When backend is configured but no session, force auth screen.
  if (hasBackend && !session?.user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />
  }

  const renderScreen = () => {
    switch (onboardingStep) {
      case 'auth':
        return <AuthScreen onAuthenticated={handleAuthenticated} />
      case 'batch':
        return <BatchOnboarding student={student} onNext={handleBatchNext} />
      case 'preview':
        return (
          <TimetablePreviewScreen
            initialRows={timetableDraft}
            onSaved={handleTimetableSaved}
          />
        )
      default:
        return (
          <AppShell
            activeTab={activeTab}
            onTabChange={setActiveTab}
            student={student}
            statsRefreshKey={statsRefreshKey}
          >
            {activeTab === 'home' && (
              <HomeScreen
                student={student}
                statsRefreshKey={statsRefreshKey}
                dataVersion={dataVersion}
                onOpenStats={() => setActiveTab('stats')}
                onStatsRefresh={() => setStatsRefreshKey((k) => k + 1)}
              />
            )}
            {activeTab === 'stats' && <StatsScreen student={student} statsRefreshKey={statsRefreshKey} />}
            {activeTab === 'bunk' && (
              <BunkCalcScreen
                student={student}
                statsRefreshKey={statsRefreshKey}
                onUpdateGoal={(goal) => {
                  updateStudent({ attendance_goal_percent: goal })
                  setStudentState(getStudent())
                }}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsScreen
                student={student}
                onEditTimetable={() => {
                  setTimetableDraft(getTimetable())
                  setOnboardingStep('preview')
                }}
                onReupload={() => {
                  setTimetableDraft(getTimetable())
                  setOnboardingStep('preview')
                }}
                onLogout={handleLogout}
              />
            )}
          </AppShell>
        )
    }
  }

  return renderScreen()
}
