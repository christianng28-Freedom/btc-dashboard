'use client'
import { usePathname } from 'next/navigation'
import { tabFor } from '@/components/look/tabs'
import { MainArea } from './MainArea'
import { NavSidebar } from './NavSidebar'
import { TopBar } from './TopBar'

/**
 * The room every tab sits in: a dusk sky in the tab's own colours, with the
 * side panel and top bar resting on it and the page as a sheet in front. The
 * colours cross-fade as the reader moves between tabs.
 */
export function Shell({ children }: { children: React.ReactNode }) {
  const { accent, sky } = tabFor(usePathname())
  return (
    <div className="app-shell flex h-dvh overflow-hidden" style={{ '--accent': accent, '--sky-top': sky.top, '--sky-mid': sky.mid } as React.CSSProperties}>
      <NavSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <MainArea>{children}</MainArea>
      </div>
    </div>
  )
}
