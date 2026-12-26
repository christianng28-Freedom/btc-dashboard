'use client'
import { useState } from 'react'
import { buttonClass, fieldClass, Figure } from '@/components/home/ui'
import { Tile } from '@/components/look/tiles'
import { useStoredState } from '@/hooks/useStoredState'
import { comparePosition, suggestAllocation } from '@/lib/calc/allocation'

/**
 * From the score to a position: the overall score sets a Kelly-based range,
 * and the visitor's own holding is placed against it. The assumptions are
 * always on show.
 */

const VERDICT = {
  'in-band': 'Within the range',
  overweight: 'More than the range',
  underweight: 'Less than the range',
} as const

interface Position {
  btcUsd: number
  totalPortfolioUsd: number
}

function parsePosition(raw: unknown): Position | null {
  const p = raw as Partial<Position> | null
  if (typeof p?.btcUsd !== 'number' || typeof p.totalPortfolioUsd !== 'number') return null
  const { btcUsd, totalPortfolioUsd } = p
  // Written so that NaN fails too
  if (!(btcUsd >= 0 && totalPortfolioUsd > 0 && btcUsd <= totalPortfolioUsd)) return null
  return { btcUsd, totalPortfolioUsd }
}

export function AllocationPanel({ overallScore, tenYearYield }: { overallScore: number | null; tenYearYield?: number | null }) {
  const [position, setPosition] = useStoredState<Position | null>('btc-position', parsePosition, null)
  const [editing, setEditing] = useState(false)
  const [btcUsd, setBtcUsd] = useState('')
  const [totalUsd, setTotalUsd] = useState('')
  const [saveError, setSaveError] = useState<string | null>(null)

  if (overallScore == null) {
    return <Tile tone="gold"><p className="text-sm text-white/85">This needs the overall score, which has not loaded yet.</p></Tile>
  }

  const range = suggestAllocation({ convictionScore: overallScore, riskFreeRatePct: tenYearYield })
  const [least, most] = [range.suggestedMinPct, range.suggestedMaxPct]
  const mine = position ? (position.btcUsd / position.totalPortfolioUsd) * 100 : null
  const { conviction, expectedReturnPct, volatilityPct, riskFreeRatePct } = range.assumptions

  const save = () => {
    const next = parsePosition({ btcUsd: parseFloat(btcUsd), totalPortfolioUsd: parseFloat(totalUsd) })
    if (!next) return setSaveError('Enter a portfolio total above zero, and a Bitcoin value no larger than it.')
    if (!setPosition(next)) return setSaveError('This browser is blocking saved data.')
    setSaveError(null)
    setEditing(false)
  }

  return (
    <Tile tone="gold">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <Figure big heading label="Bitcoin as a share of a portfolio" value={`${least.toFixed(0)} to ${most.toFixed(0)}%`} detail="A quarter to a half of what the Kelly formula gives for today’s score" />
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <Figure label="You hold" value={mine == null ? 'Not entered' : `${mine.toFixed(1)}%`} detail={mine == null ? undefined : VERDICT[comparePosition(mine, range)]} />
          <button
            onClick={() => {
              setEditing((e) => !e)
              setSaveError(null)
              if (position) {
                setBtcUsd(String(position.btcUsd))
                setTotalUsd(String(position.totalPortfolioUsd))
              }
            }}
            className={buttonClass}
          >
            {editing ? 'Cancel' : position ? 'Change' : 'Enter what you hold'}
          </button>
        </div>
      </div>

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
          className="mt-5 flex flex-wrap items-end gap-3"
        >
          <label className="text-[13px] text-white/85">
            Value of your Bitcoin (US$)
            <input type="number" inputMode="decimal" min="0" value={btcUsd} onChange={(e) => setBtcUsd(e.target.value)} className={`${fieldClass} mt-1 block w-44`} />
          </label>
          <label className="text-[13px] text-white/85">
            Whole portfolio (US$)
            <input type="number" inputMode="decimal" min="0" value={totalUsd} onChange={(e) => setTotalUsd(e.target.value)} className={`${fieldClass} mt-1 block w-44`} />
          </label>
          <button type="submit" className={buttonClass}>Save</button>
          {saveError && <p role="alert" className="text-sm text-serious">▲ {saveError}</p>}
        </form>
      )}

      {/* The range on a line from none to all of a portfolio */}
      <div className="mt-7 mb-1" role="img" aria-label={`Range ${least.toFixed(0)} to ${most.toFixed(0)}%${mine == null ? '' : `, you hold ${mine.toFixed(1)}%`}`}>
        <div className="relative h-4 rounded-full bg-black/25">
          <div className="absolute inset-y-0 rounded-full bg-linear-to-r from-[#ffb14d] to-[#ffd68f]" style={{ left: `${least}%`, width: `${Math.max(1, most - least)}%` }} />
          {mine != null && (
            <div className="absolute -top-2 h-8 w-1 -translate-x-1/2 rounded-full bg-white shadow-[0_0_14px_rgba(255,255,255,0.7)]" style={{ left: `${mine}%` }}>
              <span className={`absolute -top-6 text-[13px] font-semibold whitespace-nowrap text-white ${mine > 85 ? 'right-0' : mine < 8 ? 'left-0' : 'left-1/2 -translate-x-1/2'}`}>You</span>
            </div>
          )}
        </div>
        <div className="mt-2 flex justify-between text-xs text-white/70 tabular-nums"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div>
      </div>

      <p className="mt-4 text-[13px] leading-relaxed text-white/80">
        A score of {conviction.toFixed(0)} is taken to mean a {expectedReturnPct.toFixed(0)}% yearly return, with {volatilityPct.toFixed(0)}% volatility and {riskFreeRatePct.toFixed(1)}% on safe money.
        The full formula gives {range.fullKellyPct.toFixed(0)}%, which is too much for something this volatile. This is a model, not advice.
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-white/70">
        The home page&apos;s example mix is a fixed table for a whole portfolio, so its Bitcoin share is lower. What you enter is saved in this browser only.
      </p>
    </Tile>
  )
}
