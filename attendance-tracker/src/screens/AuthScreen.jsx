import { useState, useEffect } from 'react'
import { CalendarCheck, Fingerprint } from 'lucide-react'
import { hasBackend, supabase } from '../lib/supabaseClient'
import { setStudent } from '../lib/store'

export default function AuthScreen({ onAuthenticated }) {
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')

  // Read any OAuth error Supabase put in the URL query string.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const err = params.get('error')
    const errDesc = params.get('error_description')
    if (err) {
      setError(`${err}: ${decodeURIComponent(errDesc || 'Sign-in failed. Please check your Supabase/Google OAuth settings.')}`)
    }
  }, [])

  const handleContinue = async () => {
    setError('')
    if (hasBackend) {
      setStatus('loading')
      try {
        const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: window.location.origin,
          },
        })
        if (oauthError) {
          console.error('OAuth error', oauthError)
          setError(oauthError.message)
          setStatus('idle')
          return
        }
        if (!data?.url) {
          setError('Could not start Google sign-in. Check your Supabase redirect URLs.')
          setStatus('idle')
          return
        }
        setStatus('redirecting')
      } catch (err) {
        console.error('OAuth network error', err)
        setError('Network error while starting sign-in. Please check your connection and try again.')
        setStatus('idle')
      }
      return
    }

    // Local-only fallback when Supabase is not configured.
    const student = setStudent({
      email: 'student@example.com',
      full_name: 'Student',
      avatar_url: '',
      batch: 'ALL',
      attendance_goal_percent: 75,
      notifications_enabled: true,
      theme: 'light',
      onboarding_complete: false,
    })
    onAuthenticated(student)
  }

  return (
    <div className="min-h-svh flex flex-col items-center justify-center px-6 bg-[var(--paper)]">
      <div className="w-24 h-24 bg-[var(--marigold)] rounded-[var(--radius-lg)] flex items-center justify-center shadow-md mb-6">
        <CalendarCheck className="w-12 h-12 text-white" />
      </div>
      <p className="font-heading font-bold text-3xl text-[var(--ink)] text-center mb-1">
        roll.</p>
      <h1 className="font-heading font-bold text-2xl text-[var(--ink)] text-center mb-3">
        Smart Attendance
      </h1>
      <p className="text-sm text-[var(--ink-soft)] text-center mb-10 max-w-xs">
        Upload your timetable, mark attendance, and track your percentage — all from your phone.
      </p>

      <button
        onClick={handleContinue}
        disabled={status === 'loading' || status === 'redirecting'}
        className="w-full max-w-xs flex items-center justify-center gap-3 bg-[var(--ink)] hover:opacity-90 disabled:opacity-60 text-[var(--surface)] font-bold py-4 px-6 rounded-[var(--radius-md)] shadow-sm min-h-[56px] transition-opacity"
      >
        <Fingerprint className="w-5 h-5" />
        {hasBackend ? 'Continue with Google' : 'Continue Offline'}
      </button>

      {status === 'redirecting' && (
        <p className="text-xs text-[var(--ink-soft)] mt-3">Redirecting to Google…</p>
      )}

      {error && (
        <div className="max-w-xs mt-4 p-3 rounded-[var(--radius-md)] bg-[var(--brick-soft)] text-[var(--brick)] text-xs text-center">
          {error}
        </div>
      )}

      <p className="text-xs text-[var(--ink-soft)] mt-4">
        {hasBackend
          ? 'Signed-in data syncs across devices.'
          : 'Running in local-only mode. Set VITE_SUPABASE_URL to enable cloud sync.'}
      </p>
    </div>
  )
}
