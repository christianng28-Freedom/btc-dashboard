import type { OHLCV } from '@/lib/types'
import { useExtendedHistory } from './useExtendedHistory'

const recent = (candles: OHLCV[]) => candles.slice(-2000)

/** The last 2,000 daily candles, which the scores are worked out from. */
export const useHistoricalData = () => useExtendedHistory(recent)
