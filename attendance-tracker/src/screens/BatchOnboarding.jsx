import { useState } from 'react'
import { Users, Hash, Loader2 } from 'lucide-react'
import BatchSelector from '../components/BatchSelector'
import { updateStudent, saveStudentProfile, isRollNumberTaken } from '../lib/store'

export default function BatchOnboarding({ student, onNext }) {
  const [batch, setBatch] = useState(student?.batch || 'ALL')
  const [rollNumber, setRollNumber] = useState(student?.roll_number || '')
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')

  const isValid = batch && rollNumber.trim().length > 0

  const handleContinue = async () => {
    if (!isValid || status === 'saving') return
    setError('')
    setStatus('saving')

    const trimmed = rollNumber.trim()

    // Security: one roll number cannot be linked to multiple accounts.
    try {
      const taken = await isRollNumberTaken(trimmed)
      if (taken) {
        setError('This roll number is already linked to another account. Contact support if this is yours.')
        setStatus('idle')
        return
      }
    } catch (err) {
      console.error(err)
      setError('Could not verify roll number. Please try again.')
      setStatus('idle')
      return
    }

    // Save locally and, when backend is active, wait for remote sync.
    const profile = updateStudent({ batch, roll_number: trimmed })
    if (profile) {
      try {
        await saveStudentProfile(profile)
      } catch (err) {
        console.error(err)
        setError('Failed to save your profile. Please try again.')
        setStatus('idle')
        return
      }
    }

    onNext()
  }

  return (
    <div className="min-h-svh flex flex-col px-6 pt-12 pb-8 bg-[var(--paper)]">
      <div className="mb-8">
        <div className="w-12 h-12 bg-[var(--purple-soft)] rounded-[var(--radius-md)] flex items-center justify-center mb-4">
          <Users className="w-6 h-6 text-[var(--purple)]" />
        </div>
        <h1 className="font-heading font-bold text-2xl text-[var(--ink)] mb-2">Your details</h1>
        <p className="text-sm text-[var(--ink-soft)]">
          Tell us your batch and roll number so we can load the right schedule.
        </p>
      </div>

      <div className="flex-1 space-y-6">
        <div>
          <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide mb-2">Batch</p>
          <BatchSelector value={batch} onChange={setBatch} />
        </div>

        <div>
          <p className="text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide mb-2">Roll Number</p>
          <div className="relative">
            <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ink-soft)]" />
            <input
              type="text"
              inputMode="numeric"
              value={rollNumber}
              onChange={(e) => {
                setError('')
                setRollNumber(e.target.value.replace(/\D/g, '').slice(0, 12))
              }}
              placeholder="e.g. 24101"
              className="w-full bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-md)] pl-10 pr-4 py-3.5 text-[var(--ink)] font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[var(--marigold)]"
            />
          </div>
          {error && (
            <p className="text-xs text-[var(--brick)] mt-2">{error}</p>
          )}
        </div>
      </div>

      <button
        onClick={handleContinue}
        disabled={!isValid || status === 'saving'}
        className={`w-full font-bold py-4 rounded-[var(--radius-md)] min-h-[56px] transition-opacity flex items-center justify-center gap-2 ${
          isValid && status !== 'saving'
            ? 'bg-[var(--ink)] text-[var(--surface)] active:opacity-90'
            : 'bg-[var(--surface-border)] text-[var(--ink-soft)] cursor-not-allowed'
        }`}
      >
        {status === 'saving' && <Loader2 className="w-4 h-4 animate-spin" />}
        Continue
      </button>
    </div>
  )
}
