'use client'
import { useMemo, useState } from 'react'
import { shortDate } from '@/components/home/ui'
import { Tile, Waiting } from '@/components/look/tiles'
import { type Country, DOTS, STANCES, stanceOf, useWorld } from './world'

const [W, H] = [960, 440]

/** Keeps a coastline that crosses the date line in one piece, instead of drawing a line round the world. */
function unbroken(ring: Array<[number, number]>): Array<[number, number]> {
  let turn = 0
  return ring.map(([lon, lat], i) => {
    const step = i ? lon - ring[i - 1][0] : 0
    if (Math.abs(step) > 180) turn -= Math.sign(step) * 360
    return [lon + turn, lat]
  })
}

/** Equal Earth: a flat map on which every country keeps its true relative size. */
function flat([lon, lat]: [number, number]): [number, number] {
  const t = Math.asin((Math.sqrt(3) / 2) * Math.sin((lat * Math.PI) / 180))
  const [t2, t6] = [t * t, t ** 6]
  const x = (2 * Math.sqrt(3) * ((lon * Math.PI) / 180) * Math.cos(t)) / (3 * (9 * 0.003796 * t6 * t2 + 7 * 0.000893 * t6 + 3 * -0.081106 * t2 + 1.340264))
  const y = t * (0.003796 * t6 * t2 + 0.000893 * t6 - 0.081106 * t2 + 1.340264)
  return [W / 2 + x * 178, H * 0.585 - y * 178]
}

export function StanceMap({ countries }: { countries: Country[] }) {
  const world = useWorld()
  const [code, setCode] = useState('840')
  const [over, setOver] = useState<string | null>(null)
  const known = useMemo(() => new Map(countries.map((c) => [c.numericCode, c])), [countries])
  const shapes = useMemo(
    () =>
      (world.data ?? [])
        .filter((l) => l.name !== 'Antarctica')
        .map((l) => ({ id: l.id, name: l.name, d: l.rings.map((ring) => `M${unbroken(ring).map((p) => flat(p).map((v) => v.toFixed(1)).join(' ')).join('L')}Z`).join('') })),
    [world.data],
  )
  const country = known.get(code)!
  const stance = stanceOf(country.tier)
  const hovered = over ? known.get(over) : undefined
  // The chosen country is drawn last, so its outline is not covered
  const ordered = [...shapes].sort((a, b) => Number(a.id === code) - Number(b.id === code))

  return (
    <Tile tone="navy" className="sm:col-span-2 xl:col-span-4">
      <div className="grid gap-x-8 gap-y-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="relative">
          {world.data ? (
            <svg viewBox="118 6 822 434" className="w-full" role="img" aria-label="World map coloured by rules on Bitcoin" onPointerLeave={() => setOver(null)}>
              {ordered.map((s) => {
                const c = known.get(s.id)
                return (
                  <path
                    key={`${s.id}${s.name}`}
                    d={s.d}
                    fill={c ? stanceOf(c.tier).color : '#3b4d74'}
                    stroke={s.id === code ? '#ffffff' : '#16244a'}
                    strokeWidth={s.id === code ? 1.8 : 0.6}
                    className={c ? 'cursor-pointer transition-[filter] hover:brightness-115' : undefined}
                    onPointerEnter={() => setOver(c ? s.id : null)}
                    onClick={c && (() => setCode(s.id))}
                  />
                )
              })}
              {Object.entries(DOTS).filter(([id]) => known.has(id)).map(([id, spot]) => {
                const [x, y] = flat(spot)
                return <circle key={id} cx={x} cy={y} r="5" fill={stanceOf(known.get(id)!.tier).color} stroke={id === code ? '#ffffff' : '#16244a'} strokeWidth="1.6" className="cursor-pointer" onPointerEnter={() => setOver(id)} onClick={() => setCode(id)} />
              })}
            </svg>
          ) : (
            <Waiting state={world.isError ? 'error' : 'loading'} height={380} />
          )}
          <p className="h-5 text-[13px] text-white/85" aria-hidden>
            {hovered ? <><span className="font-semibold text-white">{hovered.name}</span>, {stanceOf(hovered.tier).label.toLowerCase()}. Click to read more.</> : 'Click a coloured country to read about its rules. Grey ones are not tracked.'}
          </p>
        </div>
        <div className="rounded-xl bg-black/20 p-4 sm:p-5" aria-live="polite">
          <h3 className="font-(family-name:--font-display) text-2xl font-bold tracking-tight text-white">{country.name}</h3>
          <p className="mt-1.5 flex items-center gap-2 text-sm font-semibold text-white">
            <span aria-hidden className="size-3 rounded-[4px]" style={{ background: stance.color }} />
            {stance.label}
            {country.since && <span className="font-normal text-white/75">since {shortDate(country.since)}</span>}
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-white/85">{country.details}</p>
        </div>
      </div>

      <div className="mt-6 grid gap-x-6 gap-y-6 border-t border-white/12 pt-5 sm:grid-cols-2 lg:grid-cols-[2fr_4fr_3.2fr_2.2fr_2.2fr]">
        {STANCES.map(({ tier, label, color }) => {
          const list = countries.filter((c) => c.tier === tier).sort((a, b) => a.name.localeCompare(b.name))
          return (
            <div key={tier}>
              <h3 className="flex items-baseline gap-2 text-sm text-white/85">
                <span aria-hidden className="size-3 self-center rounded-[4px]" style={{ background: color }} />
                {label} <span className="font-(family-name:--font-display) text-xl font-bold text-white">{list.length}</span>
              </h3>
              <ul className="mt-2 flex flex-wrap gap-1">
                {list.map((c) => (
                  <li key={c.numericCode}>
                    <button onClick={() => setCode(c.numericCode)} aria-pressed={c.numericCode === code} className={`min-h-7 rounded-md px-2 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-white ${c.numericCode === code ? 'bg-ink font-semibold text-page' : 'bg-black/20 text-white/85 hover:bg-white/12'}`}>
                      {c.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
    </Tile>
  )
}
