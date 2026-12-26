import { Fragment } from 'react'
import Link from 'next/link'
import {
  formatLevel,
  formatMoveSize,
  type DerivedMoves,
  type Instrument,
  type InstrumentGroup,
  type MarketSnapshot,
} from '@/lib/markets/instruments'
import { Note, shortDate } from './ui'

export interface MarketRow {
  inst: Instrument
  snap: MarketSnapshot
  moves: DerivedMoves
}

const GROUPS: InstrumentGroup[] = ['Stocks', 'Rates and credit', 'Currencies', 'Commodities', 'Crypto']

/**
 * Green and red only for things you can own. A rising yield, spread or VIX is
 * not good news, so those stay neutral and the sign carries the direction.
 */
function directionClass(inst: Instrument, size: number | null): string {
  if (inst.unit !== 'price' || inst.id === 'vix') return 'text-ink'
  if (size == null || Math.abs(size) < 0.05) return 'text-ink-2'
  return size > 0 ? 'text-up' : 'text-down'
}

function RangeBar({ row }: { row: MarketRow }) {
  const { inst, snap, moves } = row
  if (!snap.range1y || moves.position == null) return <span className="text-ink-3">no data</span>
  const { low, high, lowDate, highDate } = snap.range1y
  return (
    <div
      title={`Low ${formatLevel(inst, low)} on ${shortDate(lowDate)}, high ${formatLevel(inst, high)} on ${shortDate(highDate)}`}
      className="w-full min-w-28 py-1"
    >
      <div
        className="relative h-3"
        role="img"
        aria-label={`${Math.round(moves.position)}% of the way from the one-year low to the high`}
      >
        <span className="absolute inset-x-0 top-1 h-1 rounded-full bg-track" />
        <span
          className="absolute top-0 size-3 -translate-x-1/2 rounded-full border-2 border-surface bg-ink"
          style={{ left: `${Math.max(0, Math.min(100, moves.position))}%` }}
        />
      </div>
      <div className="mt-0.5 flex justify-between text-xs tabular-nums text-ink-3">
        <span>{formatLevel(inst, low)}</span>
        <span>{formatLevel(inst, high)}</span>
      </div>
    </div>
  )
}

function Row({ row }: { row: MarketRow }) {
  const { inst, snap, moves } = row
  const unusual = moves.timesUsual != null && moves.timesUsual >= 2
  return (
    <tr className="border-t border-line align-middle hover:bg-white/[0.025]">
      <th scope="row" className="py-1.5 pr-3 text-left font-normal">
        <Link href={inst.href} className="text-[15px] text-ink hover:underline">
          {inst.name}
        </Link>
        <div className="sm:hidden">
          <span className="text-xs tabular-nums text-ink-2">
            {formatLevel(inst, snap.last)}, {shortDate(snap.asOf)}
          </span>
          <RangeBar row={row} />
        </div>
      </th>
      <td className="whitespace-nowrap hidden py-1.5 pr-3 text-right tabular-nums sm:table-cell">
        <div className="text-[15px] text-ink">{formatLevel(inst, snap.last)}</div>
        <div className="text-xs text-ink-3">{shortDate(snap.asOf)}</div>
      </td>
      <td className="whitespace-nowrap hidden py-1.5 pr-3 text-right text-sm tabular-nums text-ink-2 md:table-cell">
        {moves.daySize == null ? 'n/a' : formatMoveSize(inst, moves.daySize)}
      </td>
      <td className={`whitespace-nowrap py-1.5 pr-3 text-right text-[15px] font-medium tabular-nums ${directionClass(inst, moves.weekSize)}`}>
        {moves.weekSize == null ? 'n/a' : formatMoveSize(inst, moves.weekSize)}
      </td>
      <td
        className={`py-1.5 text-right text-sm tabular-nums sm:pr-6 ${unusual ? 'font-semibold text-ink' : 'text-ink-2'}`}
      >
        {moves.timesUsual == null ? 'n/a' : `${moves.timesUsual.toFixed(1)}×`}
      </td>
      <td className="whitespace-nowrap hidden w-[30%] py-1 sm:table-cell">
        <RangeBar row={row} />
      </td>
    </tr>
  )
}

export function MovesTable({ rows }: { rows: MarketRow[] }) {
  return (
    <div>
      <table className="w-full border-collapse">
        <thead>
          <tr className="text-xs text-ink-2">
            <th scope="col" className="pb-2 pr-3 text-left font-medium">Market</th>
            <th scope="col" className="hidden pb-2 pr-3 text-right font-medium sm:table-cell">Last</th>
            <th scope="col" className="hidden pb-2 pr-3 text-right font-medium md:table-cell">Day</th>
            <th scope="col" className="pb-2 pr-3 text-right font-medium">Week</th>
            <th scope="col" className="pb-2 text-right font-medium sm:pr-6">Versus usual</th>
            <th scope="col" className="hidden pb-2 text-left font-medium sm:table-cell">One-year low to high</th>
          </tr>
        </thead>
        <tbody>
          {GROUPS.map((g) => (
            <Fragment key={g}>
              <tr>
                <th colSpan={6} scope="rowgroup" className="pt-3 pb-1 text-left text-sm font-medium text-ink-2">
                  {g}
                </th>
              </tr>
              {rows.filter((r) => r.inst.group === g).map((r) => <Row key={r.inst.id} row={r} />)}
            </Fragment>
          ))}
        </tbody>
      </table>
      <Note className="mt-3">
        &ldquo;Versus usual&rdquo; divides this week&apos;s move by the average one-week move over the past year, so 2.0× is
        twice the normal size. Crypto&apos;s day is the last 24 hours. Yields and spreads move in basis points (bps), hundredths of a percentage point.
      </Note>
    </div>
  )
}
