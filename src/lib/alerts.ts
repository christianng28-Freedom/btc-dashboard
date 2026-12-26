export type AlertPriority = 'critical' | 'warning' | 'info'

export interface Alert {
  id: string
  priority: AlertPriority
  title: string
  detail: string
  value?: string
}

export interface AlertInputs {
  rsi?: number
  fearGreed?: number
  fearGreedLabel?: string
  fundingRate?: number
  oiDeviationPct?: number
  piCycleGapPct?: number | null
  price?: number
  ma200?: number
  ma50?: number
  stochRsiK?: number
}

const PRIORITY_ORDER: Record<AlertPriority, number> = {
  critical: 0,
  warning: 1,
  info: 2,
}

/**
 * Evaluate alert rules from current market inputs.
 * Returns up to 5 alerts sorted by priority.
 */
export function evaluateAlerts(inputs: AlertInputs): Alert[] {
  const alerts: Alert[] = []

  const { rsi, fearGreed, fundingRate, oiDeviationPct, piCycleGapPct, price, ma200, ma50, stochRsiK } = inputs

  // ── RSI extremes ────────────────────────────────────────────────
  if (rsi !== undefined) {
    if (rsi >= 80) {
      alerts.push({
        id: 'rsi-overbought',
        priority: 'critical',
        title: 'RSI is far overbought',
        detail: 'Readings above 80 have often come before a fall.',
        value: rsi.toFixed(1),
      })
    } else if (rsi >= 70) {
      alerts.push({
        id: 'rsi-high',
        priority: 'warning',
        title: 'RSI is overbought',
        detail: 'The price has risen fast. Above 70 counts as overbought.',
        value: rsi.toFixed(1),
      })
    } else if (rsi <= 20) {
      alerts.push({
        id: 'rsi-oversold',
        priority: 'critical',
        title: 'RSI is far oversold',
        detail: 'Readings below 20 are rare and have often come before a rebound.',
        value: rsi.toFixed(1),
      })
    } else if (rsi <= 30) {
      alerts.push({
        id: 'rsi-low',
        priority: 'warning',
        title: 'RSI is oversold',
        detail: 'The price has fallen fast. Below 30 counts as oversold, where bounces often start.',
        value: rsi.toFixed(1),
      })
    }
  }

  // ── Fear & Greed extremes ───────────────────────────────────────
  if (fearGreed !== undefined) {
    if (fearGreed >= 80) {
      alerts.push({
        id: 'fg-extreme-greed',
        priority: 'critical',
        title: 'Extreme greed',
        detail: 'The mood is greedy. Past market tops have come at readings like this.',
        value: fearGreed.toString(),
      })
    } else if (fearGreed >= 70) {
      alerts.push({
        id: 'fg-greed',
        priority: 'warning',
        title: 'Greed is high',
        detail: 'Investors are confident. A good time to check how much risk you hold.',
        value: fearGreed.toString(),
      })
    } else if (fearGreed <= 15) {
      alerts.push({
        id: 'fg-extreme-fear',
        priority: 'critical',
        title: 'Extreme fear',
        detail: 'The mood is fearful. Buying at readings like this has often paid off.',
        value: fearGreed.toString(),
      })
    } else if (fearGreed <= 30) {
      alerts.push({
        id: 'fg-fear',
        priority: 'warning',
        title: 'Fear is high',
        detail: 'Investors are nervous, which can be a chance to buy.',
        value: fearGreed.toString(),
      })
    }
  }

  // ── Funding Rate ────────────────────────────────────────────────
  if (fundingRate !== undefined) {
    if (fundingRate >= 0.0005) {
      alerts.push({
        id: 'funding-extreme',
        priority: 'critical',
        title: 'Funding rate is extreme',
        detail: 'Buyers are paying a lot to borrow. A fall could force many of them to sell.',
        value: (fundingRate * 100).toFixed(4) + '%',
      })
    } else if (fundingRate >= 0.0003) {
      alerts.push({
        id: 'funding-high',
        priority: 'warning',
        title: 'Funding rate is high',
        detail: 'Above 0.03%, borrowing to buy is building up in the futures market.',
        value: (fundingRate * 100).toFixed(4) + '%',
      })
    } else if (fundingRate < -0.0001) {
      alerts.push({
        id: 'funding-negative',
        priority: 'info',
        title: 'Funding rate is negative',
        detail: 'Those betting on a fall are paying to do so, which has often been good for the price.',
        value: (fundingRate * 100).toFixed(4) + '%',
      })
    }
  }

  // ── Open Interest ───────────────────────────────────────────────
  if (oiDeviationPct !== undefined) {
    if (oiDeviationPct >= 30) {
      alerts.push({
        id: 'oi-very-elevated',
        priority: 'warning',
        title: 'Open interest is very high',
        detail: `Futures bets are ${oiDeviationPct.toFixed(0)}% above their 90-day average, so sharp moves are likelier.`,
        value: `+${oiDeviationPct.toFixed(0)}%`,
      })
    } else if (oiDeviationPct >= 20) {
      alerts.push({
        id: 'oi-elevated',
        priority: 'info',
        title: 'Open interest is high',
        detail: `Futures bets are ${oiDeviationPct.toFixed(0)}% above their 90-day average. Watch for them closing at once.`,
        value: `+${oiDeviationPct.toFixed(0)}%`,
      })
    }
  }

  // ── Pi Cycle ────────────────────────────────────────────────────
  if (piCycleGapPct !== null && piCycleGapPct !== undefined) {
    if (piCycleGapPct <= 2) {
      alerts.push({
        id: 'pi-cycle-near',
        priority: 'critical',
        title: 'Pi Cycle top signal',
        detail: piCycleGapPct <= 0 ? 'The 111-day average has crossed twice the 350-day average, as at past tops.' : 'The 111-day average is about to cross twice the 350-day average, as at past tops.',
        value: `${piCycleGapPct.toFixed(1)}% gap`,
      })
    } else if (piCycleGapPct <= 10) {
      alerts.push({
        id: 'pi-cycle-warning',
        priority: 'warning',
        title: 'Pi Cycle lines are closing in',
        detail: 'The two averages that crossed at past tops are getting close.',
        value: `${piCycleGapPct.toFixed(1)}% gap`,
      })
    }
  }

  // ── Price vs 200 SMA ────────────────────────────────────────────
  if (price !== undefined && ma200 !== undefined && ma200 > 0) {
    const devPct = ((price - ma200) / ma200) * 100
    if (devPct <= -20) {
      alerts.push({
        id: 'price-below-200',
        priority: 'warning',
        title: 'Well below the 200-day average',
        detail: `Bitcoin is ${Math.abs(devPct).toFixed(0)}% below its 200-day average, which is bear market territory.`,
        value: `−${Math.abs(devPct).toFixed(0)}%`,
      })
    } else if (devPct >= 100) {
      alerts.push({
        id: 'price-far-above-200',
        priority: 'info',
        title: 'Far above the 200-day average',
        detail: `Bitcoin is ${devPct.toFixed(0)}% above its 200-day average, which is high by past standards.`,
        value: `+${devPct.toFixed(0)}%`,
      })
    }
  }

  // ── StochRSI extremes ───────────────────────────────────────────
  if (stochRsiK !== undefined) {
    if (stochRsiK >= 90) {
      alerts.push({
        id: 'stoch-overbought',
        priority: 'info',
        title: 'Stochastic RSI is overbought',
        detail: 'Above 90, the latest rise may be running out of breath.',
        value: stochRsiK.toFixed(0),
      })
    } else if (stochRsiK <= 10) {
      alerts.push({
        id: 'stoch-oversold',
        priority: 'info',
        title: 'Stochastic RSI is oversold',
        detail: 'Below 10, the latest fall may be running out of breath.',
        value: stochRsiK.toFixed(0),
      })
    }
  }

  // Sort by priority, take top 5
  return alerts
    .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority])
    .slice(0, 5)
}
