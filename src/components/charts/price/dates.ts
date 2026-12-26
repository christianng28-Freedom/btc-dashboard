/** Candle times are in seconds and in UTC. */
export const dayMonth = (time: number, year = false) =>
  new Date(time * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year && { year: 'numeric' }), timeZone: 'UTC' })

export const clock = (time: number) =>
  `${new Date(time * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`
