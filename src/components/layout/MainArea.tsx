'use client'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { PersistentOnChainPanel } from './PersistentOnChainPanel'

export function MainArea({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isOnChain = pathname === '/bitcoin/on-chain'
  const page = useRef<HTMLElement>(null)

  // A new tab starts at its top
  useEffect(() => {
    page.current?.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="sheet min-h-0 flex-1 overflow-hidden bg-page sm:mr-3 sm:mb-3 sm:rounded-2xl">
      <main ref={page} className="h-full overflow-x-hidden overflow-y-auto p-2 sm:p-4 lg:p-6">
        {/* Regular pages — hidden when on-chain tab is active */}
        {!isOnChain && children}
        {/* On-chain panel — stays mounted after first visit so iframes survive tab switches */}
        <PersistentOnChainPanel isActive={isOnChain} />
      </main>
    </div>
  )
}
