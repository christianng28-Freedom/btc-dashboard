import Link from 'next/link'

/** The grid every group of tiles sits on. */
export const tileGrid = 'grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4'

/**
 * A coloured tile that tips up into place as it scrolls in. It clips without
 * becoming a scroll area, which would take over the scroll-driven animations inside.
 */
export function Panel({ from, to, className = '', children }: { from: string; to: string; className?: string; children: React.ReactNode }) {
  return (
    <section
      className={`scrub-card @container relative flex flex-col overflow-clip rounded-2xl p-4 sm:p-5 ${className}`}
      style={{ background: `linear-gradient(160deg, ${from}, ${to})` }}
    >
      {children}
    </section>
  )
}

/** A label, its figure and one line of context. Big ones shrink to fit a narrow tile. */
export function Figure({
  label,
  value,
  detail,
  href,
  big,
  heading,
}: {
  label: string
  value: string
  detail?: React.ReactNode
  href?: string
  big?: boolean
  heading?: boolean
}) {
  const Label = heading ? 'h2' : 'div'
  return (
    <div>
      <Label className="text-sm text-white/80">
        {href ? <Link href={href} className="hover:text-white hover:underline">{label}</Link> : label}
      </Label>
      <div
        className={`font-(family-name:--font-display) leading-none font-bold tracking-tight whitespace-nowrap text-white ${big ? 'mt-1 [font-stretch:112%]' : 'mt-1.5 text-[22px]'}`}
        style={big ? { fontSize: `min(2.5rem, ${(100 / (value.length * 0.63)).toFixed(1)}cqi)` } : undefined}
      >
        {value}
      </div>
      {detail && <div className="mt-1.5 text-[13px] text-white/80">{detail}</div>}
    </div>
  )
}

/** The heading above a group of tiles. */
export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <h2 className="font-(family-name:--font-display) text-2xl font-bold tracking-tight text-ink sm:text-3xl">{children}</h2>
      {aside}
    </div>
  )
}

/** A small row of either-or buttons. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly T[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="flex max-w-full overflow-x-auto rounded-lg bg-black/25 p-1" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          aria-pressed={value === o}
          className={`min-h-7 flex-1 rounded-md px-3 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-link ${
            value === o ? 'bg-ink font-semibold text-page' : 'text-ink-2 hover:text-ink'
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  )
}

export function Note({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return <p className={`text-xs leading-relaxed text-ink-3 ${className}`}>{children}</p>
}

/** "24 Dec", or "24 Dec 2025" when it is not this year. */
export function shortDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  const sameYear = d.getUTCFullYear() === new Date().getUTCFullYear()
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: sameYear ? undefined : 'numeric',
    timeZone: 'UTC',
  })
}

export const monthYear = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })

export const buttonClass =
  'inline-flex min-h-8 items-center justify-center rounded-md border border-white/20 px-3 text-sm text-white/85 transition-colors hover:bg-white/10 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link'

export const fieldClass =
  'h-9 rounded-md border border-white/20 bg-black/30 px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-link'
