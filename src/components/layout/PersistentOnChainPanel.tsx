'use client'
import { useState } from 'react'
import { OnChainContent } from './OnChainContent'

/**
 * Builds the On-chain tab on the first visit, then hides it instead of removing
 * it, so its embedded charts are still loaded on the way back.
 */
export function PersistentOnChainPanel({ isActive }: { isActive: boolean }) {
  const [visited, setVisited] = useState(isActive)
  if (isActive && !visited) setVisited(true)
  if (!visited) return null
  return (
    <div className={isActive ? undefined : 'hidden'}>
      <OnChainContent />
    </div>
  )
}
