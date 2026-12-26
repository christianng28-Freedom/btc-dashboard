'use client'
import { Children, isValidElement } from 'react'
import { PAGE } from '@/components/home/color'
import { SectionTitle, tileGrid } from '@/components/home/ui'
import { type KeyFigure, KeyFigures } from './KeyFigures'
import { SectionBar } from './SectionBar'
import { TabScene, type SceneRidge } from './TabScene'
import { tabById } from './tabs'
import type { SpanControl } from './useSpan'

export function Footer() {
  return (
    <footer className="mx-auto mt-10 flex max-w-[1400px] flex-wrap justify-between gap-x-6 gap-y-1 border-t border-line py-5 text-xs text-ink-3">
      <span>
        Built by{' '}
        <a href="https://www.metisaihk.com" className="text-ink-2 underline underline-offset-2 hover:text-ink">
          Metis AI Advisory
        </a>
      </span>
      <span>For information only. Not investment advice.</span>
    </footer>
  )
}

/**
 * The layout of every tab but the home page. The takeaway sits on a sky in the
 * tab's own colours, with its figures as a landscape. Below come a bar with the
 * sections and the date range, the key figures, and the charts in groups.
 */
export function TabPage({
  tab,
  title,
  lead,
  ridges,
  years = 2,
  shared,
  caption,
  scene,
  span,
  figures,
  figuresNote,
  children,
}: {
  tab: string
  title: string
  /** The takeaway: what the figures say now, in a sentence or two. */
  lead: React.ReactNode
  ridges?: SceneRidge[] | null
  years?: number
  /** One scale for every ridge, for projections of the same thing. */
  shared?: boolean
  /** What the ridges are and what their colours mean. */
  caption?: string
  /** A picture to use instead of the landscape. */
  scene?: React.ReactNode
  /** The date range all its charts follow. */
  span?: SpanControl
  figures: KeyFigure[]
  figuresNote?: string
  /** `Group`s, whose titles also become the bar. */
  children: React.ReactNode
}) {
  const { sky } = tabById(tab)
  const names = Children.toArray(children).flatMap((c) => (isValidElement<GroupProps>(c) && c.type === Group ? [c.props.nav ?? c.props.title] : []))
  return (
    <div>
      <header
        className="relative -mx-2 -mt-2 h-[28rem] overflow-hidden sm:-mx-4 sm:-mt-4 md:h-[26rem] lg:-mx-6 lg:-mt-6"
        style={{ background: `linear-gradient(to bottom, ${sky.top}, ${sky.mid} 42%, ${sky.horizon} 88%, ${PAGE})` }}
      >
        {/* The foot always melts into the page, with or without a landscape */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-page to-transparent" />
        {scene ?? (ridges && <TabScene ridges={ridges} years={years} sky={sky} shared={shared} />)}
        <div className="pointer-events-none relative mx-auto max-w-[1448px] px-4 pt-6 sm:px-8 md:pt-8 lg:px-6">
          <div className="max-w-[680px]">
            <h1 className="font-(family-name:--font-display) text-[34px] leading-[1.05] font-bold tracking-tight text-white [font-stretch:112%] sm:text-[42px]">{title}</h1>
            <p className="mt-3 max-w-[62ch] text-base leading-relaxed text-white/90">{lead}</p>
          </div>
        </div>
        {caption && (ridges || scene) && (
          <p className="pointer-events-none absolute bottom-0 left-4 hidden max-w-[60%] text-xs text-white/75 sm:left-8 sm:block lg:left-6">{caption}</p>
        )}
      </header>
      {/* Full width, so tiles can tip forward past the margins without a sideways scrollbar */}
      <div className="-mx-2 overflow-x-clip px-2 sm:-mx-4 sm:px-4 lg:-mx-6 lg:px-6">
        <div className="mx-auto max-w-[1400px] space-y-10 pt-4">
          <SectionBar key={tab} names={['Key figures', ...names]} sky={sky} span={span} />
          <Group title="Key figures" note={figuresNote} grid=""><KeyFigures figures={figures} /></Group>
          {children}
        </div>
        <Footer />
      </div>
    </div>
  )
}

interface GroupProps {
  title: string
  /** A shorter name for the bar. */
  nav?: string
  note?: React.ReactNode
  aside?: React.ReactNode
  grid?: string
  children: React.ReactNode
}

/** A titled group of tiles on the shared grid. */
export function Group({ title, note, aside, grid = tileGrid, children }: GroupProps) {
  return (
    <section data-section className="scroll-mt-16">
      <SectionTitle
        aside={
          (note || aside) && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {note && <p className="max-w-[72ch] text-sm text-ink-2">{note}</p>}
              {aside}
            </div>
          )
        }
      >
        {title}
      </SectionTitle>
      <div className={grid}>{children}</div>
    </section>
  )
}
