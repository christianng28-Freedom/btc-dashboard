import type { Quadrant } from '@/lib/calc/regime'

/**
 * The growth and inflation rulebook: what each combination has tended to mean
 * for the main assets. General background, the same for every reader.
 */

export type Stance = 'Favoured' | 'Neutral' | 'Less favoured' | 'Avoided'

export interface QuadrantInfo {
  name: string
  growthUp: boolean
  inflationUp: boolean
  summary: string
  assets: Array<{ name: string; stance: Stance; note: string }>
  signs: string[]
}

export const QUADRANTS: Record<Quadrant, QuadrantInfo> = {
  goldilocks: {
    name: 'Goldilocks',
    growthUp: true,
    inflationUp: false,
    summary: 'Growth is holding up while inflation cools. Shares and Bitcoin have tended to do best here.',
    assets: [
      { name: 'Equities', stance: 'Favoured', note: 'Earnings forecasts tend to rise. Growth and technology lead first.' },
      { name: 'Bitcoin', stance: 'Favoured', note: 'Sensitive to easier money, so it tends to rise with it.' },
      { name: 'Treasuries', stance: 'Neutral', note: 'Falling yields help, but shares usually beat them.' },
      { name: 'Gold', stance: 'Neutral', note: 'Holds its value, but lags when inflation is contained.' },
      { name: 'Cash', stance: 'Less favoured', note: 'The cost of sitting out is highest here.' },
    ],
    signs: [
      'The yield curve steepens and the 10-year yield sits above the 2-year',
      'CPI moves down towards 2.5%',
      'The Fed is on hold or cutting, and real yields fall',
      'High-yield spreads are below 350 bps and narrowing',
    ],
  },
  reflation: {
    name: 'Reflation',
    growthUp: true,
    inflationUp: true,
    summary: 'Growth is holding up and inflation is rising. Gold and commodities have tended to lead.',
    assets: [
      { name: 'Gold', stance: 'Favoured', note: 'A long-standing hedge against rising prices.' },
      { name: 'Bitcoin', stance: 'Favoured', note: 'Has tended to follow growth in the money supply.' },
      { name: 'Equities', stance: 'Neutral', note: 'Energy, materials and value hold up better than expensive growth shares.' },
      { name: 'Cash', stance: 'Less favoured', note: 'Loses buying power as prices rise.' },
      { name: 'Treasuries', stance: 'Avoided', note: 'Rising yields cut bond prices. Inflation-linked bonds suit this better.' },
    ],
    signs: [
      'CPI rises while unemployment stays low',
      'Lending and the money supply grow faster',
      'Commodity prices climb and the dollar weakens',
      'Services inflation and wages stay high',
    ],
  },
  stagflation: {
    name: 'Stagflation',
    growthUp: false,
    inflationUp: true,
    summary: 'Growth is slowing while inflation rises. Historically the hardest mix for most assets.',
    assets: [
      { name: 'Gold', stance: 'Favoured', note: 'Has been the steadiest store of value in this mix.' },
      { name: 'Cash', stance: 'Favoured', note: 'Protects capital while other assets reprice.' },
      { name: 'Equities', stance: 'Less favoured', note: 'Margins and valuations fall together. Defensive sectors hold up best.' },
      { name: 'Bitcoin', stance: 'Less favoured', note: 'Tends to fall hard when money is tightening.' },
      { name: 'Treasuries', stance: 'Avoided', note: 'Inflation eats the income while yields rise.' },
    ],
    signs: [
      'Unemployment rises while CPI stays above 4%',
      'The Fed raises rates into slowing growth',
      'An energy or food price shock',
      'Fed net liquidity shrinks',
    ],
  },
  deflation: {
    name: 'Deflation',
    growthUp: false,
    inflationUp: false,
    summary: 'Growth and inflation are both slowing. Government bonds have tended to do best.',
    assets: [
      { name: 'Treasuries', stance: 'Favoured', note: 'Long bonds gain most as yields fall.' },
      { name: 'Gold', stance: 'Neutral', note: 'Holds its value, and tends to gain once the Fed starts easing.' },
      { name: 'Cash', stance: 'Neutral', note: 'Keeps its buying power while prices are flat or falling.' },
      { name: 'Equities', stance: 'Less favoured', note: 'Cyclical and growth shares fall most. Utilities and staples hold up better.' },
      { name: 'Bitcoin', stance: 'Less favoured', note: 'Suffers when money is withdrawn, until policy turns.' },
    ],
    signs: [
      'Unemployment rises while CPI heads below 2%',
      'High-yield spreads go above 600 bps',
      'Banks tighten lending and borrowers pay down debt',
      'Fed net liquidity falls sharply',
    ],
  },
}
