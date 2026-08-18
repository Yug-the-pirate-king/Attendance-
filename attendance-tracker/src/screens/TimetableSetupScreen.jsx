import { Keyboard, SkipForward } from 'lucide-react'

export default function TimetableSetupScreen({ onManual, onSkip }) {
  return (
    <div className="min-h-svh flex flex-col px-6 pt-12 pb-8 bg-[var(--paper)]">
      <div className="mb-8">
        <h1 className="font-heading font-bold text-2xl text-[var(--ink)] mb-2">Set up your timetable</h1>
        <p className="text-sm text-[var(--ink-soft)]">
          Enter your weekly timetable manually. You can edit it any time from Settings.
        </p>
      </div>

      <div className="flex-1 flex flex-col gap-4">
        <button
          onClick={onManual}
          className="w-full flex items-center gap-4 bg-[var(--marigold)] hover:opacity-90 text-[var(--surface)] font-bold py-5 px-6 rounded-[var(--radius-md)] min-h-[64px] shadow-sm active:opacity-90 transition-opacity"
        >
          <Keyboard className="w-6 h-6" />
          Enter Timetable Manually
        </button>
      </div>

      <button
        onClick={onSkip}
        className="w-full flex items-center justify-center gap-2 text-[var(--ink-soft)] font-semibold py-4 min-h-[44px]"
      >
        <SkipForward className="w-4 h-4" />
        Skip for now
      </button>
    </div>
  )
}
