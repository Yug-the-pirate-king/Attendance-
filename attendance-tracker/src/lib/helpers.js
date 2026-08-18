import { format, addDays, subDays, startOfWeek, startOfMonth, endOfMonth, isSameDay, parse } from 'date-fns'

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function getDayName(date) {
  return DAYS[date.getDay()]
}

export function toISODate(date) {
  // Use explicit local getters to avoid timezone drift near midnight.
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatDisplayDate(date) {
  return format(date, 'EEE, d MMMM')
}

export function padTime(time) {
  if (!time) return ''
  const [h, mm, ...rest] = String(time).split(':')
  if (!h || mm === undefined) return time
  const suffix = rest.length > 0 ? `:${rest.join(':')}` : ''
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}${suffix}`
}

export function formatTimeRange(start, end) {
  if (!start || !end) return ''
  const s = padTime(start)
  const e = padTime(end)
  return `${s.slice(0, 5)} - ${e.slice(0, 5)}`
}

export function getWeekDates(date) {
  const start = startOfWeek(date, { weekStartsOn: 0 })
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export function nextDay(date) {
  return addDays(date, 1)
}

export function previousDay(date) {
  return subDays(date, 1)
}

export function isToday(date) {
  return isSameDay(date, new Date())
}

export function parseDateInput(value) {
  if (!value) return new Date()
  // Parse strictly as local calendar date so timezones cannot shift the day.
  return parse(value, 'yyyy-MM-dd', new Date())
}

export function sortByTime(rows) {
  return [...rows].sort((a, b) => a.start_time.localeCompare(b.start_time))
}

export function getCalendarDays(date) {
  const monthStart = startOfMonth(date)
  const monthEnd = endOfMonth(date)
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 })
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 })

  const days = []
  let current = calendarStart
  while (current <= calendarEnd) {
    days.push(current)
    current = addDays(current, 1)
  }
  return days
}

export function computeLectureCount(startTime, endTime) {
  if (!startTime || !endTime) return 0
  const [sh, sm] = startTime.split(':').map(Number)
  const [eh, em] = endTime.split(':').map(Number)
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0
  let startMinutes = sh * 60 + sm
  let endMinutes = eh * 60 + em
  // Handle slots that wrap past midnight.
  if (endMinutes < startMinutes) endMinutes += 24 * 60
  const hours = (endMinutes - startMinutes) / 60
  return Math.max(0, Math.round(hours * 10) / 10)
}
