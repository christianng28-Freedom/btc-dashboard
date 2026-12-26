'use client'
import { useState } from 'react'
import { Figure } from '@/components/home/ui'
import { Chip } from '@/components/look/fields'
import { dollars, shortDollars } from '@/components/look/series'
import { Tile } from '@/components/look/tiles'
import type { Asset } from './AssetMap'

const PRESETS = [1, 5, 10, 25, 50, 100]
// The slider runs from 0.1% to 100% in equal steps of multiplication
const toShare = (slide: number) => 10 ** (-1 + (slide / 100) * 3)
const toSlide = (share: number) => ((Math.log10(share) + 1) / 3) * 100

export function WhatIf({ assets, price, supply }: { assets: Asset[]; price: number; supply: number }) {
  const [name, setName] = useState('Gold')
  const [slide, setSlide] = useState(toSlide(10))
  const asset = assets.find((a) => a.name === name) ?? assets[0]
  const share = toShare(slide)
  const worth = asset.value * (share / 100)
  const implied = supply ? worth / supply : 0
  const times = price ? implied / price : 0
  const text = `${share.toFixed(share < 1 ? 2 : share < 9.95 ? 1 : 0)}%`
  return (
    <Tile tone="gold">
      <div className="grid items-center gap-x-14 gap-y-7 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <p className="text-sm text-white/80">If Bitcoin were worth</p>
          <p className="mt-1 font-(family-name:--font-display) text-4xl font-bold tracking-tight text-white tabular-nums [font-stretch:112%]">{text} of {/^(Art|Silver|Gold)/.test(asset.name) ? asset.name.toLowerCase() : `all ${asset.name.toLowerCase()}`}</p>
          <input
            type="range" min={0} max={100} step={0.5} value={slide}
            onChange={(e) => setSlide(Number(e.target.value))}
            aria-label="Share of the asset’s value" aria-valuetext={text}
            className="slide mt-6 w-full" style={{ '--at': `${slide}%` } as React.CSSProperties}
          />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {PRESETS.map((p) => <Chip key={p} on={Math.abs(share - p) < p * 0.02} onClick={() => setSlide(toSlide(p))}>{p}%</Chip>)}
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-white/12 pt-4" role="group" aria-label="Asset to compare with">
            {assets.map((a) => <Chip key={a.name} on={a.name === asset.name} onClick={() => setName(a.name)}>{a.name}</Chip>)}
          </div>
        </div>
        <div className="space-y-5 lg:border-l lg:border-white/12 lg:pl-12">
          <Figure big heading label="One bitcoin would cost" value={implied ? dollars(implied > 1000 ? Math.round(implied) : implied) : 'n/a'} detail={times ? `${times >= 10 ? times.toFixed(0) : times.toFixed(1)} times today’s price` : undefined} />
          <div className="flex flex-wrap gap-x-10 gap-y-4">
            <Figure label="All bitcoin would be worth" value={shortDollars(worth)} />
            <Figure label={`${asset.name} today`} value={shortDollars(asset.value)} />
          </div>
        </div>
      </div>
    </Tile>
  )
}
