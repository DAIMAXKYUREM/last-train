'use client'

import { useEffect } from 'react'
import { ALL_SECTIONS } from '@/lib/content'
import { RouteMap } from './stages/RouteMap'
import { StampRally } from './stages/StampRally'
import { SplitFlap } from './stages/SplitFlap'
import { TicketMachine } from './stages/TicketMachine'
import { TicketWallet } from './stages/TicketWallet'
import { CommuterPass } from './stages/CommuterPass'
import { ProjectsLCD } from './stages/ProjectsLCD'

/**
 * Host for full-screen, art-directed section worlds.
 *
 * A section with a `stage` gets one of these instead of the sliding panel. It
 * opens *after* the train has stopped, so the arrival still happens and then
 * you land somewhere that looks nothing like a carriage — which is the point.
 *
 * The hold-back is a CSS animation delay rather than a timer in state. Same
 * result, no re-render, and the entrance stays in the stylesheet next to the
 * rest of the motion instead of being half in JavaScript.
 *
 * Adding a stage is: write the component, register it below, set `stage` on the
 * section. Everything without one keeps the panel, so this grows a section at a
 * time rather than needing all eight designed before any of it ships.
 */

/** Roughly how long the train takes to pull in. Matches MotionController. */
const ARRIVAL_MS = 900

export function Stage({ activeId, onClose }: { activeId: string | null; onClose: () => void }) {
  const section = ALL_SECTIONS.find((s) => s.id === activeId && s.stage)

  useEffect(() => {
    if (!section) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [section, onClose])

  if (!section) return null

  return (
    <div
      // Keyed by section so the entrance replays when switching between stages.
      key={section.id}
      className="stage-enter fixed inset-0 z-40 overflow-hidden"
      style={{ animationDelay: `${ARRIVAL_MS}ms` }}
    >
      {section.stage === 'route' && <RouteMap section={section} onClose={onClose} />}
      {section.stage === 'stamps' && <StampRally section={section} onClose={onClose} />}
      {section.stage === 'flap' && <SplitFlap section={section} onClose={onClose} />}
      {section.stage === 'machine' && <TicketMachine section={section} onClose={onClose} />}
      {section.stage === 'tickets' && <TicketWallet section={section} onClose={onClose} />}
      {section.stage === 'pass' && <CommuterPass section={section} onClose={onClose} />}
      {section.stage === 'lcd' && <ProjectsLCD section={section} onClose={onClose} />}
    </div>
  )
}
