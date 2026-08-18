import { useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { getCalendarDays, toISODate, isToday } from '../lib/helpers'

export default function CalendarGrid({
  currentDate,
  selectedDate,
  onSelectDate,
  onChangeMonth,
  getDayStatus,
}) {
  const days = useMemo(() => getCalendarDays(currentDate), [currentDate])
  const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const monthLabel = currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  const isCurrentMonth = (date) => date.getMonth() === currentDate.getMonth()
  const selectedString = selectedDate ? toISODate(selectedDate) : ''

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-4">
        <button
          aria-label="Previous month"
          onClick={() => onChangeMonth(-1)}
          className="p-2 rounded-[var(--radius-md)] bg-[var(--surface)] border border-[var(--surface-border)] text-[var(--ink-soft)] min-h-[44px] min-w-[44px] flex items-center justify-center active:scale-95 transition-transform"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h2 className="font-heading font-bold text-lg text-[var(--ink)]">{monthLabel}</h2>
        <button
          aria-label="Next month"
          onClick={() => onChangeMonth(1)}
          className="p-2 rounded-[var(--radius-md)] bg-[var(--surface)] border border-[var(--surface-border)] text-[var(--ink-soft)] min-h-[44px] min-w-[44px] flex items-center justify-center active:scale-95 transition-transform"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 mb-2">
        {weekDays.map((d) => (
          <div key={d} className="text-center text-[10px] font-bold text-[var(--ink-soft)] uppercase tracking-wide py-1">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((date) => {
          const dateString = toISODate(date)
          const active = selectedString === dateString
          const today = isToday(date)
          const status = getDayStatus?.(date) || {}
          const inMonth = isCurrentMonth(date)

          return (
            <button
              key={dateString}
              onClick={() => onSelectDate(date)}
              className={`relative flex flex-col items-center justify-center aspect-square rounded-[var(--radius-md)] text-sm font-semibold transition-all min-h-[44px] ${
                active
                  ? 'bg-[var(--ink)] text-[var(--surface)] shadow-md scale-105'
                  : today
                    ? 'bg-[var(--marigold)]/15 text-[var(--marigold-deep)] border border-[var(--marigold)]/30'
                    : 'bg-[var(--surface)] border border-[var(--surface-border)] text-[var(--ink)]'
              } ${!inMonth ? 'opacity-40' : ''}`}
            >
              <span>{date.getDate()}</span>
              {status.hasClasses && (
                <span className="flex gap-0.5 mt-1">
                  {status.missed && <span className="w-1.5 h-1.5 rounded-full bg-[var(--brick)]" />}
                  {status.attended && <span className="w-1.5 h-1.5 rounded-full bg-[var(--sage)]" />}
                  {status.cancelled && <span className="w-1.5 h-1.5 rounded-full bg-[var(--slate)]" />}
                  {status.unmarked && <span className="w-1.5 h-1.5 rounded-full bg-[var(--marigold)]" />}
                </span>
              )}
              {status.isHoliday && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--purple)]" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
