'use client'
import { useState } from 'react'
import { useStoredState } from '@/hooks/useStoredState'
import { formatLevel, INSTRUMENT_BY_ID, INSTRUMENTS, type Instrument, type InstrumentId } from '@/lib/markets/instruments'
import type { MarketRow } from './MovesTable'
import { fieldClass, Figure, Note, Panel } from './ui'

export interface AlertLevel {
  id: InstrumentId
  side: 'above' | 'below'
  level: number
}

const DEFAULTS: AlertLevel[] = [
  { id: 'real10y', side: 'above', level: 3 },
  { id: 'us10y', side: 'above', level: 5.25 },
  { id: 'hy', side: 'above', level: 450 },
  { id: 'vix', side: 'above', level: 25 },
]

const MAX_ALERTS = 20

const tileButton =
  'inline-flex min-h-7 items-center justify-center rounded-md bg-white/10 px-2.5 text-[13px] text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white'

function parseAlerts(raw: unknown): AlertLevel[] | null {
  if (!Array.isArray(raw)) return null
  return raw
    .filter(
      (a): a is AlertLevel =>
        typeof a?.id === 'string' &&
        a.id in INSTRUMENT_BY_ID &&
        (a.side === 'above' || a.side === 'below') &&
        typeof a.level === 'number' &&
        isFinite(a.level),
    )
    .slice(0, MAX_ALERTS)
}

const isCrossed = (a: AlertLevel, last: number) => (a.side === 'above' ? last > a.level : last < a.level)

function gapText(inst: Instrument, a: AlertLevel, last: number): string {
  const gap = Math.abs(a.level - last)
  if (inst.unit === 'yield') return `${Math.round(gap * 100)} bps`
  if (inst.unit === 'spread') return `${Math.round(gap)} bps`
  return `${((gap / Math.abs(last)) * 100).toFixed(1)}%`
}

const unitHint = (inst: Instrument) =>
  inst.unit === 'yield' ? '%' : inst.unit === 'spread' ? 'bps' : inst.prefix ? 'US$' : 'level'

/** Today's value on its one-year range, with the zone past the alert level shaded. */
function Gauge({ a, row, hit }: { a: AlertLevel; row: MarketRow; hit: boolean }) {
  const { last, range1y } = row.snap
  const ends = [last, a.level, ...(range1y ? [range1y.low, range1y.high] : [])]
  const lo = Math.min(...ends)
  const span = Math.max(...ends) - lo || 1
  // Leave room at both ends so markers are never cut off
  const pct = (v: number) => 3 + ((v - lo) / span) * 94
  return (
    <div className="relative mt-1 h-3" aria-hidden>
      <span className="absolute inset-x-0 top-[3px] h-1.5 rounded-full bg-white/15" />
      <span
        className="absolute top-[3px] h-1.5 rounded-full bg-serious/50"
        style={a.side === 'above' ? { left: `${pct(a.level)}%`, right: 0 } : { left: 0, width: `${pct(a.level)}%` }}
      />
      <span className="absolute top-0 h-3 w-0.5 -translate-x-1/2 bg-serious" style={{ left: `${pct(a.level)}%` }} />
      <span
        className={`absolute top-0 size-3 -translate-x-1/2 rounded-full ring-2 ring-[#231f45] ${hit ? 'bg-serious' : 'bg-ink'}`}
        style={{ left: `${pct(last)}%` }}
      />
    </div>
  )
}

export function AlertLevels({ rows }: { rows: MarketRow[] }) {
  const [alerts, setAlerts] = useStoredState('home-alert-levels', parseAlerts, DEFAULTS)
  const [editing, setEditing] = useState(false)
  const [id, setId] = useState<InstrumentId>('spx')
  const [side, setSide] = useState<AlertLevel['side']>('above')
  const [level, setLevel] = useState('')
  const [error, setError] = useState<string | null>(null)

  const save = (next: AlertLevel[] | null) => {
    const ok = setAlerts(next)
    setError(ok ? null : 'This browser is blocking saved data, so the change was not kept.')
    return ok
  }

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    const value = Number(level.replace(/,/g, ''))
    if (level.trim() === '' || !isFinite(value)) {
      setError('Enter the level as a number.')
      return
    }
    if (alerts.length >= MAX_ALERTS) {
      setError(`You can keep up to ${MAX_ALERTS} levels. Remove one first.`)
      return
    }
    if (save([...alerts, { id, side, level: value }])) setLevel('')
  }

  const state = alerts.map((a, i) => {
    const row = rows.find((r) => r.inst.id === a.id)
    return { a, i, inst: INSTRUMENT_BY_ID[a.id], row, crossed: row ? isCrossed(a, row.snap.last) : false }
  })
  const crossed = state.filter((s) => s.crossed).length
  // Crossed levels first, so one never hides at the bottom of the list
  state.sort((x, y) => Number(y.crossed) - Number(x.crossed))

  const headline = alerts.length === 0 ? 'None set' : crossed === 0 ? 'None crossed' : `▲ ${crossed} crossed`
  return (
    <Panel from={crossed ? '#6a4214' : '#3a3560'} to="#151a30">
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4">
        <button className={tileButton} onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>
      <Figure heading big label="Your alert levels" value={headline} detail={alerts.length ? `of ${alerts.length} watched while this page is open` : 'Choose Edit to add one.'} />

      <ul className="mt-auto space-y-2 pt-4">
        {state.map(({ a, i, inst, row, crossed: hit }) => (
          <li key={`${a.id}-${a.side}-${a.level}-${i}`}>
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <span className="min-w-0 truncate text-white">{inst.name}</span>
              {editing ? (
                <button
                  className={tileButton}
                  onClick={() => save(alerts.filter((_, j) => j !== i))}
                  aria-label={`Remove ${inst.name} ${a.side} ${formatLevel(inst, a.level)}`}
                >
                  Remove
                </button>
              ) : row ? (
                <span className="font-semibold whitespace-nowrap tabular-nums text-white">{formatLevel(inst, row.snap.last)}</span>
              ) : (
                <span className="text-white/70">no data</span>
              )}
            </div>
            {row && <Gauge a={a} row={row} hit={hit} />}
            <div className="mt-0.5 flex justify-between gap-2 text-xs text-white/75 tabular-nums">
              <span>{a.side} {formatLevel(inst, a.level)}</span>
              {row && <span className={hit ? 'font-semibold text-serious' : ''}>{hit ? '▲ Crossed' : `${gapText(inst, a, row.snap.last)} away`}</span>}
            </div>
          </li>
        ))}
      </ul>

      {editing && (
        <form onSubmit={add} className="mt-3 flex flex-wrap items-end gap-2 border-t border-white/15 pt-3">
          <select
            aria-label="Market"
            value={id}
            onChange={(e) => setId(e.target.value as InstrumentId)}
            className={`${fieldClass} min-w-0 flex-1 basis-40`}
          >
            {INSTRUMENTS.map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Above or below"
            value={side}
            onChange={(e) => setSide(e.target.value as AlertLevel['side'])}
            className={fieldClass}
          >
            <option value="above">above</option>
            <option value="below">below</option>
          </select>
          <input
            aria-label={`Level in ${unitHint(INSTRUMENT_BY_ID[id])}`}
            placeholder={unitHint(INSTRUMENT_BY_ID[id])}
            inputMode="decimal"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className={`${fieldClass} w-24`}
          />
          <button type="submit" className={tileButton}>
            Add
          </button>
          <button type="button" className={tileButton} onClick={() => save(null)}>
            Reset
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-serious">
          {error}
        </p>
      )}
      <Note className="mt-3 text-white/70!">Past-year range. Saved in this browser.</Note>
    </Panel>
  )
}
