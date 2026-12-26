import { ColorType, CrosshairMode, type ChartOptions, type DeepPartial } from 'lightweight-charts'

/** Rising and falling, as on every other chart here. */
export const UP = '#3fcbb7'
export const DOWN = '#ff8a5c'
const LINE = 'rgba(255,255,255,0.45)'

/** The price chart draws on the tile behind it, in the page's own font. */
export const chartTheme = (): DeepPartial<ChartOptions> => ({
  layout: {
    background: { type: ColorType.Solid, color: 'transparent' },
    textColor: 'rgba(255,255,255,0.7)',
    fontFamily: getComputedStyle(document.body).fontFamily,
    fontSize: 12,
    // The page names and links TradingView under the chart instead
    attributionLogo: false,
    panes: { enableResize: false, separatorColor: 'rgba(255,255,255,0.14)' },
  },
  grid: { vertLines: { visible: false }, horzLines: { color: 'rgba(255,255,255,0.06)' } },
  rightPriceScale: { borderVisible: false },
  timeScale: { borderVisible: false },
  crosshair: { mode: CrosshairMode.Normal, vertLine: { color: LINE, labelBackgroundColor: '#33415f' }, horzLine: { color: LINE, labelBackgroundColor: '#33415f' } },
})
