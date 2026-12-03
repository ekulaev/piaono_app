import { shiftDay, type Journal } from './journal'

export const CALENDAR_WEEKS = 5
const WEEK_DAYS = 7

function weekStart(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay()
  return shiftDay(day, -((weekday + 6) % WEEK_DAYS))
}

function calendarStart(today: string, offsetWeeks: number): string {
  return shiftDay(weekStart(today), -(offsetWeeks + CALENDAR_WEEKS - 1) * WEEK_DAYS)
}

export function calendarWeeks(today: string, offsetWeeks: number) {
  const start = calendarStart(today, offsetWeeks)
  return Array.from({ length: CALENDAR_WEEKS }, (_, week) =>
    Array.from({ length: WEEK_DAYS }, (_, weekday) => {
      const day = shiftDay(start, week * WEEK_DAYS + weekday)
      return { day, future: day > today }
    }),
  )
}

export function journalTotals(journal: Journal, today: string) {
  const start = weekStart(today)
  const totals = { days: 0, firstDay: null as string | null, weekDays: 0, weekMs: 0 }
  for (const [day, { ms }] of Object.entries(journal)) {
    totals.days++
    if (totals.firstDay === null || day < totals.firstDay) totals.firstDay = day
    if (day >= start && day <= today) {
      totals.weekDays++
      totals.weekMs += ms
    }
  }
  return totals
}

export function canGoEarlier(today: string, offsetWeeks: number, firstDay: string): boolean {
  return firstDay < calendarStart(today, offsetWeeks)
}

export function canGoLater(offsetWeeks: number): boolean {
  return offsetWeeks > 0
}
