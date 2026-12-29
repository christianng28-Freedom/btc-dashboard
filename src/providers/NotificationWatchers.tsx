'use client'
import { useEffect, useEffectEvent, useRef } from 'react'
import { useConvictionScore } from '@/hooks/useConvictionScore'
import { useFearGreed } from '@/hooks/useFearGreed'
import { useFundamentalData } from '@/hooks/useFundamentalData'
import { useWebSocket } from '@/hooks/useWebSocket'
import { CALENDAR } from '@/lib/markets/calendar'
import type { NotificationCategory, NotificationSettings } from '@/lib/notifications'

type Fire = (title: string, body: string, tag: string, category: NotificationCategory) => void

// Price alert check: throttle to at most once every 10 seconds
const PRICE_CHECK_INTERVAL_MS = 10_000

/** One watcher per kind of alert, so that each loads its data only while it is switched on. */
export function NotificationWatchers({ settings, fire }: { settings: NotificationSettings; fire: Fire }) {
  const { price, sentiment, funding, conviction, economic } = settings.categories
  return (
    <>
      {price && <PriceWatcher threshold={settings.priceThreshold} fire={fire} />}
      {sentiment && <SentimentWatcher fire={fire} />}
      {funding && <FundingWatcher fire={fire} />}
      {conviction && <ConvictionWatcher fire={fire} />}
      {economic && <EconomicWatcher fire={fire} />}
    </>
  )
}

function PriceWatcher({ threshold, fire }: { threshold: number; fire: Fire }) {
  const { priceChangePercent } = useWebSocket()
  const lastCheck = useRef(0)

  useEffect(() => {
    if (priceChangePercent === null) return

    const now = Date.now()
    if (now - lastCheck.current < PRICE_CHECK_INTERVAL_MS) return
    lastCheck.current = now
    if (Math.abs(priceChangePercent) < threshold) return

    const direction = priceChangePercent > 0 ? '▲' : '▼'
    const sign = priceChangePercent > 0 ? '+' : ''
    fire(
      `BTC ${direction} ${sign}${priceChangePercent.toFixed(1)}% Today`,
      `Bitcoin has moved ${sign}${priceChangePercent.toFixed(2)}% from yesterday's close.`,
      'price-alert',
      'price'
    )
  }, [priceChangePercent, threshold, fire])

  return null
}

function SentimentWatcher({ fire }: { fire: Fire }) {
  const { current } = useFearGreed()

  useEffect(() => {
    if (!current) return
    const value = parseInt(current.value, 10)
    if (isNaN(value)) return

    if (value < 20) {
      fire(
        `Extreme Fear — F&G ${value}`,
        `Market sentiment has entered extreme fear territory (${current.value_classification}).`,
        'sentiment',
        'sentiment'
      )
    } else if (value > 80) {
      fire(
        `Extreme Greed — F&G ${value}`,
        `Market sentiment has entered extreme greed territory (${current.value_classification}).`,
        'sentiment',
        'sentiment'
      )
    }
  }, [current, fire])

  return null
}

function FundingWatcher({ fire }: { fire: Fire }) {
  const { data } = useFundamentalData()

  useEffect(() => {
    if (!data) return
    const rate = data.annualisedFundingRate
    if (rate > 50) {
      fire(
        `Funding Rate +${rate.toFixed(0)}% Ann.`,
        `BTC perpetual funding is overheated — leveraged longs at elevated liquidation risk.`,
        'funding',
        'funding'
      )
    } else if (rate < -30) {
      fire(
        `Funding Rate ${rate.toFixed(0)}% Ann.`,
        `BTC perpetual funding is deeply negative — potential short squeeze conditions.`,
        'funding',
        'funding'
      )
    }
  }, [data, fire])

  return null
}

function ConvictionWatcher({ fire }: { fire: Fire }) {
  const { score } = useConvictionScore()
  const previous = useRef<number | null>(null)

  useEffect(() => {
    if (score === null) return
    const before = previous.current
    previous.current = score
    if (before === null) return // skip first read — no crossing to detect

    if (before >= 40 && score < 40) {
      fire(
        `Conviction Score Below 40`,
        `Overall score dropped to ${score.toFixed(0)} — bearish conditions detected.`,
        'conviction',
        'conviction'
      )
    } else if (before <= 70 && score > 70) {
      fire(
        `Conviction Score Above 70`,
        `Overall score rose to ${score.toFixed(0)} — bullish signal confirmed.`,
        'conviction',
        'conviction'
      )
    } else if (before < 40 && score >= 40) {
      fire(
        `Conviction Score Recovered`,
        `Overall score recovered to ${score.toFixed(0)} — conditions improving.`,
        'conviction',
        'conviction'
      )
    }
  }, [score, fire])

  return null
}

function EconomicWatcher({ fire }: { fire: Fire }) {
  const check = useEffectEvent(() => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
    for (const event of CALENDAR.filter((e) => e.date === today)) {
      const what = event.category === 'fomc' ? event.description : `${event.description} for ${event.period}`
      fire(
        `${event.event} today`,
        `${what} is due at ${event.time} New York time.`,
        `econ-${event.date}-${event.key}`,
        'economic'
      )
    }
  })

  useEffect(() => {
    check()
    // Re-check every 6 hours in case the app is left open across midnight
    const interval = setInterval(check, 6 * 3_600_000)
    return () => clearInterval(interval)
  }, [])

  return null
}
