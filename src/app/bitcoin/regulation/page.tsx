'use client'
import { shortDate } from '@/components/home/ui'
import { yearsAgo } from '@/components/look/series'
import { Group, TabPage } from '@/components/look/TabPage'
import { GlobeScene } from '@/components/regulation/GlobeScene'
import { type RuleChange, RuleChanges } from '@/components/regulation/RuleChanges'
import { StanceMap } from '@/components/regulation/StanceMap'
import { type Country, useWorld } from '@/components/regulation/world'
import countryData from '@/data/nation-state-adoption.json'
import eventData from '@/data/regulation-events.json'

const countries = countryData as Country[]
const events = eventData as RuleChange[]
const latest = events.reduce((a, b) => (b.date > a.date ? b : a))
const count = (tier: string) => countries.filter((c) => c.tier === tier).length

export default function RegulationPage() {
  const world = useWorld()
  const year = events.filter((e) => e.date >= yearsAgo(1))
  const side = (name: RuleChange['sentiment']) => year.filter((e) => e.sentiment === name).length
  return (
    <TabPage
      tab="regulation"
      title="Regulation"
      lead={`Of ${countries.length} countries tracked, ${count('permissive') + count('legal-tender')} openly allow Bitcoin and ${count('banned')} ban it. The latest change was in ${latest.country === 'United States' ? 'the United States' : latest.country}, on ${new Date(`${latest.date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}.`}
      scene={world.data ? <GlobeScene lands={world.data} countries={countries} /> : <></>}
      figures={[
        { label: 'Allow it', value: String(count('permissive') + count('legal-tender')), detail: `Of ${countries.length} countries tracked` },
        { label: 'Neutral', value: String(count('neutral')), detail: 'Neither helped nor held back' },
        { label: 'Restrict it', value: String(count('restrictive')), detail: 'Heavy taxes or limits' },
        { label: 'Ban it', value: String(count('banned')), detail: 'The largest is China' },
        { label: 'Changes in a year', value: String(year.length), detail: `${side('bullish')} good for Bitcoin, ${side('bearish')} bad` },
        { label: 'Latest change', value: shortDate(latest.date), detail: latest.country },
      ]}
    >
      <Group title="Where it is allowed" nav="Map">
        <StanceMap countries={countries} />
      </Group>
      <Group title="How the rules have changed" nav="Changes" grid="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <RuleChanges events={events} />
      </Group>
    </TabPage>
  )
}
