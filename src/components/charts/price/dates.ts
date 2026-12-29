// Kept between calls: making a formatter costs far more than using one
const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' })
const DAY = format({ day: 'numeric', month: 'short' })
const DAY_YEAR = format({ day: 'numeric', month: 'short', year: 'numeric' })
const CLOCK = format({ hour: '2-digit', minute: '2-digit' })

/** Candle times are in seconds and in UTC. */
export const dayMonth = (time: number, year = false) => (year ? DAY_YEAR : DAY).format(time * 1000)

export const clock = (time: number) => `${CLOCK.format(time * 1000)} UTC`
