import calendarData from '@/data/macro-calendar.json'

/**
 * US data releases and Fed decisions. The dates are typed in from the official
 * schedules once a year:
 *   - data releases: OMB "Schedule of Release Dates for Principal Federal
 *     Economic Indicators", published each autumn
 *   - Fed decisions: federalreserve.gov/monetarypolicy/fomccalendars.htm
 */
export interface CalendarEvent {
  date: string // YYYY-MM-DD in New York
  time: string // HH:MM in New York
  key: 'jobs' | 'cpi' | 'ppi' | 'pce' | 'retail' | 'gdp' | 'fomc'
  event: string
  period: string
  category: string
  description: string
}

export const CALENDAR = calendarData as CalendarEvent[]

export const CALENDAR_ENDS = CALENDAR.reduce((max, e) => (e.date > max ? e.date : max), '')

const newYork = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** The moment a New York date and time happens, allowing for daylight saving. */
export function newYorkInstant(date: string, time: string): Date {
  const asUtc = Date.parse(`${date}T${time}:00Z`)
  const parts = Object.fromEntries(newYork.formatToParts(asUtc).map((p) => [p.type, p.value]))
  const shown = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`)
  return new Date(asUtc + (asUtc - shown))
}

export function upcomingEvents(now: Date, limit: number): Array<CalendarEvent & { at: Date }> {
  return CALENDAR.map((e) => ({ ...e, at: newYorkInstant(e.date, e.time) }))
    .filter((e) => e.at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, limit)
}
