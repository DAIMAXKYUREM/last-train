'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState } from 'react'
import { useDeviceTier } from '@/lib/useDeviceTier'
import { Fallback2D } from '@/components/Fallback2D'
import { Hud } from '@/components/Hud'
import { Panel } from '@/components/Panel'
import { Stage } from '@/components/Stage'
import { Loader } from '@/components/Loader'
import { RadioPanel } from '@/components/RadioPanel'
import { ChatPanel } from '@/components/ChatPanel'
import { ALL_SECTIONS } from '@/lib/content'
import { useRadio } from '@/lib/radio'
import { useAgentChat } from '@/lib/useAgentChat'

/**
 * The passenger opposite. AvatarSample_C, whose licence requires credit — see
 * the CREDITS entry in content.ts, which is an obligation rather than a nicety.
 *
 * Loaded up front despite being ~11 MB. Deferring it until the chat opened
 * halved the initial payload, but left a grey stand-in sitting beside a
 * finished character for as long as nobody spoke to him — and that looked
 * broken, which costs more than the megabytes save.
 */
const AGENT_AVATAR = '/avatar-agent.vrm'

// Kept out of the server bundle entirely — nothing in the 3D tree can render
// without a DOM, and there is no reason to ship three.js to the server.
const Scene = dynamic(() => import('@/components/Scene').then((m) => m.Scene), {
  ssr: false,
})

export default function Page() {
  const device = useDeviceTier()
  const radio = useRadio()
  const chat = useAgentChat()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  const is3D = device !== null && device.tier !== 'fallback'
  const hasStage = Boolean(ALL_SECTIONS.find((s) => s.id === activeId)?.stage)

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
        <Scene
          tier={device.tier}
          activeId={activeId}
          onSelect={select}
          onReady={onReady}
          tv={{
            title: radio.label,
            subtitle: radio.hasEmbed ? 'SPOTIFY' : '',
            // `started`, not `open` — the set stays lit while the panel is
            // hidden, because the music is still running.
            playing: radio.started,
            onOpen: () => radio.setOpen(true),
          }}
          agent={{
            url: AGENT_AVATAR,
            focus: chat.open,
            onSelect: () => chat.setOpen(true),
          }}
        />
      </div>

      <Hud activeId={activeId} onSelect={select} dimmed={activeId !== null} />

      {/* A section either gets a bespoke full-screen stage or the sliding
          panel — never both. */}
      <Panel activeId={hasStage ? null : activeId} onClose={close} />
      <Stage activeId={activeId} onClose={close} />
      <RadioPanel radio={radio} />
      <ChatPanel chat={chat} />

      <Loader ready={ready} />
    </>
  )
}
