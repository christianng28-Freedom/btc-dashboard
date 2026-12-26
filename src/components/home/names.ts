import type { Instrument, InstrumentId } from '@/lib/markets/instruments'

const SHORT: Partial<Record<InstrumentId, string>> = {
  ixic: 'Nasdaq',
  n225: 'Nikkei',
  us2y: '2-year yield',
  us10y: '10-year yield',
  real10y: '10-year real yield',
  curve: 'Yield curve',
  dxy: 'US dollar',
  wti: 'Oil',
}

/** A name short enough for a small tile or a chart label. */
export const shortName = (inst: Instrument) => SHORT[inst.id as InstrumentId] ?? inst.name
