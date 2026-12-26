'use client'
import type { EconomyPrint } from '@/app/api/markets/route'
import type { Series } from '@/app/api/markets/history/route'
import { useSize } from '@/hooks/useSize'
import { daysBetween } from '@/lib/calc/series-stats'
import { CALENDAR_ENDS, upcomingEvents, type CalendarEvent } from '@/lib/markets/calendar'
import { PAGE } from './color'
import { scatter } from './ridges'
import { Note, shortDate } from './ui'

const PRINT_FOR: Record<CalendarEvent['key'], EconomyPrint['key']> = {
  jobs: 'jobs',
  cpi: 'cpi',
  ppi: 'ppi',
  pce: 'corePce',
  retail: 'retail',
  gdp: 'gdp',
  fomc: 'fedFunds',
}

const DAYS_SHOWN = 5
const DAY = 86_400_000
const DROPS = [22, 52, 30, 60, 38] // lengths of the cords, so the lanterns do not hang in a row
const STARS = scatter(90)

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
const clock = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const countdown = (days: number) => (days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`)

interface Stop {
  day: number
  days: number
  events: ReturnType<typeof upcomingEvents>
}

function Lantern({ stop, i, glow }: { stop: Stop; i: number; glow: number }) {
  const d = new Date(stop.day)
  return (
    <div
      className="scrub-light relative flex h-[68px] w-[62px] shrink-0 flex-col items-center justify-center rounded-[46%/40%] text-[#3a1400]"
      style={{
        '--i': i,
        background: `repeating-linear-gradient(to bottom, rgb(120 40 0 / 0.16) 0 1px, transparent 1px 9px), radial-gradient(ellipse at 50% 55%, #fff0c4, #ffbe55 52%, #ea7a2c)`,
        boxShadow: `0 0 ${16 + 56 * glow}px ${20 * glow}px rgb(255 165 70 / ${0.12 + 0.4 * glow})`,
      } as React.CSSProperties}
    >
      <span className="absolute -top-1 h-1.5 w-7 rounded-sm bg-[#8a3a12]" aria-hidden />
      <span className="absolute -bottom-1 h-1.5 w-7 rounded-sm bg-[#8a3a12]" aria-hidden />
      <span className="font-(family-name:--font-display) text-[26px] leading-none font-bold tracking-tight">{d.getDate()}</span>
      <span className="mt-0.5 text-xs leading-none font-semibold">{d.toLocaleDateString('en-GB', { month: 'short' })}</span>
    </div>
  )
}

function Events({ stop, economy }: { stop: Stop; economy: EconomyPrint[] }) {
  return (
    <>
      <p className="text-[13px] text-white/80">
        {new Date(stop.day).toLocaleDateString('en-GB', { weekday: 'long' })}, <span className="whitespace-nowrap">{countdown(stop.days)}</span>
      </p>
      <ul className="mt-1 space-y-1.5">
        {stop.events.map((e) => {
          const last = economy.find((p) => p.key === PRINT_FOR[e.key])
          return (
            <li key={e.key} className="text-[15px] leading-snug font-semibold text-white">
              {e.event}
              <span className="block text-[13px] font-normal text-white/80">
                {clock(e.at)}
                {last && `, ${e.category === 'fomc' ? 'now' : 'last'} ${last.value}`}
              </span>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** The next release days as lanterns on a string, with one small light for every day between them. */
export function ComingUp({ economy, now, skyline }: { economy: EconomyPrint[]; now: Date; skyline: Series | undefined }) {
  const [ref, { width: w }] = useSize<HTMLDivElement>()
  const today = startOfDay(now)
  const stops: Stop[] = []
  for (const e of upcomingEvents(now, 20)) {
    const day = startOfDay(e.at)
    const same = stops.find((s) => s.day === day)
    if (same) same.events.push(e)
    else if (stops.length === DAYS_SHOWN) break
    else stops.push({ day, days: Math.round((day - today) / DAY), events: [e] })
  }
  const runway = daysBetween(now.toISOString().slice(0, 10), CALENDAR_ENDS)
  const next = stops[0]
  const furthest = stops[stops.length - 1]?.days || 1
  const glow = (days: number) => 1 - 0.75 * (days / furthest)

  // Room for each lantern's words, then the rest of the string shared out by days
  const row = w >= 900
  const ROOM = 158
  const perDay = Math.max(0, w - 40 - ROOM * stops.length) / furthest
  const xs = stops.map((s, i) => 40 + ROOM * (i + 0.5) + s.days * perDay)
  const sag = (x: number) => 20 + 4 * 26 * (x / w) * (1 - x / w)
  const bulbs = Array.from({ length: furthest + 1 }, (_, day) => {
    const after = stops.findIndex((s) => s.days >= day)
    const [d0, x0] = after > 0 ? [stops[after - 1].days, xs[after - 1]] : [0, 24]
    return { day, x: x0 + ((day - d0) / (stops[after].days - d0 || 1)) * (xs[after] - x0) }
  }).filter((b) => !stops.some((s) => s.days === b.day))

  const heights = skyline?.filter((_, i) => i % 4 === 0).map(([, v]) => v) ?? []
  const [low, high] = [Math.min(...heights), Math.max(...heights)]
  const ridge = heights.map((v, i) => `L${(i / (heights.length - 1)) * 1000} ${100 - 12 - ((v - low) / (high - low || 1)) * 80}`).join('')

  return (
    <section
      className="scrub-trail relative -mx-2 mt-4 overflow-hidden sm:-mx-4 lg:-mx-6"
      style={{ background: `linear-gradient(to bottom, ${PAGE}, #17204a 34%, #2b2a63 66%, #5a3a63 92%)` }}
    >
      <svg className="absolute inset-0 size-full" aria-hidden>
        {STARS.map((s, i) => (
          <circle key={i} cx={`${((s.x + 1.4) / 2.8) * 100}%`} cy={`${((s.y - 0.12) / 1.5) * 70}%`} r={s.size * 0.6} fill="#dfe8ff" fillOpacity={0.25 + (i % 5) * 0.1} />
        ))}
      </svg>
      {ridge && (
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-28 w-full" aria-hidden>
          <path d={`M0 100${ridge}V100Z`} fill={PAGE} />
        </svg>
      )}

      <div className="relative mx-auto max-w-[1448px] px-2 pt-12 pb-28 sm:px-4 sm:pt-14 lg:px-6">
        <h2 className="text-sm text-white/80">Coming up</h2>
        {next ? (
          <p className="mt-1 max-w-[18ch] font-(family-name:--font-display) text-4xl leading-[1.05] font-bold tracking-tight text-balance text-white [font-stretch:112%] sm:max-w-none sm:text-5xl">
            {next.events.length > 2 ? `${next.events.length} releases` : next.events.map((e) => e.event).join(' and ')} {countdown(next.days)}
          </p>
        ) : (
          <p className="mt-2 text-base text-white">No dates left in the calendar.</p>
        )}

        <div ref={ref} className="mt-5">
          {w > 0 && row && stops.length > 0 && (
            <div className="relative" style={{ height: 350 }}>
              <svg width={w} height="90" className="absolute inset-0 overflow-visible" aria-hidden>
                <path d={`M${-w * 0.2} ${sag(0) - 26}L0 ${sag(0)}${Array.from({ length: 40 }, (_, i) => `L${((i + 1) / 40) * w} ${sag(((i + 1) / 40) * w)}`).join('')}L${w * 1.2} ${sag(w) - 26}`} fill="none" stroke="#c9b6d8" strokeOpacity="0.6" strokeWidth="1.5" />
                {bulbs.map((b) => (
                  <circle key={b.day} cx={b.x} cy={sag(b.x) + 5} r={b.day ? 2.6 : 5} fill={b.day ? '#ffdf9e' : '#ffffff'} fillOpacity={b.day ? 0.75 : 1} />
                ))}
              </svg>
              <span className="absolute text-[13px] text-white/90" style={{ left: 6, top: sag(24) + 16 }}>Today</span>
              <ol>
                {stops.map((s, i) => (
                  <li key={s.day} className="absolute top-0 flex flex-col items-center text-center" style={{ left: xs[i] - ROOM / 2, width: ROOM, top: sag(xs[i]) }}>
                    <div className="sway flex flex-col items-center" style={{ animationDelay: `${i * -1.7}s` }}>
                      <span className="w-px bg-[#c9b6d8]/70" style={{ height: DROPS[i % DROPS.length] }} aria-hidden />
                      <Lantern stop={s} i={i} glow={glow(s.days)} />
                    </div>
                    <div className="mt-4">
                      <Events stop={s} economy={economy} />
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {w > 0 && !row && (
            <ol className="relative">
              <span className="absolute top-0 bottom-16 left-[31px] w-px bg-[#c9b6d8]/60" aria-hidden />
              {stops.map((s, i) => (
                <li key={s.day} className="relative flex items-center gap-5 pb-6">
                  <Lantern stop={s} i={i} glow={glow(s.days)} />
                  <div>
                    <Events stop={s} economy={economy} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
        {runway < 60 && (
          <p className="mt-3 text-sm text-serious">
            ▲ This calendar ends on {shortDate(CALENDAR_ENDS)}. The next year&apos;s dates need adding.
          </p>
        )}
        <Note className="mt-2 max-w-prose text-white/80!">
          Times are yours. {row && 'Each small light is one day. '}Official US release dates and Fed meetings, entered once a year, and agencies
          sometimes move one. The hills are the S&amp;P 500&apos;s past two years.
        </Note>
      </div>
    </section>
  )
}
