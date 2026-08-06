'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState } from 'react'
import { useDeviceTier } from '@/lib/useDeviceTier'
import { Fallback2D } from '@/components/Fallback2D'
import { Hud } from '@/components/Hud'
import { Panel } from '@/components/Panel'
import { Loader } from '@/components/Loader'

// Kept out of the server bundle entirely — nothing in the 3D tree can render
// without a DOM, and there is no reason to ship three.js to the server.
const Scene = dynamic(() => import('@/components/Scene').then((m) => m.Scene), {
  ssr: false,
})

export default function Page() {
  const device = useDeviceTier()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  const is3D = device !== null && device.tier !== 'fallback'

  useEffect(() => {
    if (!is3D) return
    document.body.classList.add('overflow-hidden')
    return () => document.body.classList.remove('overflow-hidden')
  }, [is3D])

  const select = useCallback((id: string) => setActiveId(id || null), [])
  const close = useCallback(() => setActiveId(null), [])
  const onReady = useCallback(() => setReady(true), [])

  // Hold on a flat dark field until we know what this device can do. Guessing
  // and correcting would flash a whole page layout away.
  if (device === null) return <div className="fixed inset-0 bg-[#0d121c]" />

  if (device.tier === 'fallback') return <Fallback2D />

  return (
    <>
      <div className="fixed inset-0">
        <Scene tier={device.tier} activeId={activeId} onSelect={select} onReady={onReady} />
      </div>

      <Hud activeId={activeId} onSelect={select} dimmed={activeId !== null} />
      <Panel activeId={activeId} onClose={close} />
      <Loader ready={ready} />
    </>
  )
}
