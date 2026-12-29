'use client'

import { useRef } from 'react'
import type { City } from '@/city/City'
import { city, useCity } from '@/city/store'

/** Thumbs: a stick on the left, actions on the right. Shown on touch screens only. */
export function Touch({ engine }: { engine: City | null }) {
  const knob = useRef<HTMLDivElement>(null)
  const id = useRef(-1)
  const board = useCity((s) => s.board)
  const driving = useCity((s) => s.driving)
  const flying = useCity((s) => s.flying)
  const hold = (d: number) => ({ onPointerDown: () => engine?.setClimb(d), onPointerUp: () => engine?.setClimb(0), onPointerCancel: () => engine?.setClimb(0), onPointerLeave: () => engine?.setClimb(0) })
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== id.current) return
    const r = e.currentTarget.getBoundingClientRect()
    let x = (e.clientX - r.left - r.width / 2) / (r.width * 0.36)
    let y = (e.clientY - r.top - r.height / 2) / (r.height * 0.36)
    const m = Math.hypot(x, y)
    if (m > 1) {
      x /= m
      y /= m
    }
    knob.current!.style.transform = `translate(${x * 40}px, ${y * 40}px)`
    engine?.setStick(Math.abs(x) < 0.12 ? 0 : x, Math.abs(y) < 0.12 ? 0 : -y)
  }
  const end = (e: React.PointerEvent) => {
    if (e.pointerId !== id.current) return
    id.current = -1
    knob.current!.style.transform = ''
    engine?.setStick(0, 0)
  }
  const pad = 'pointer-events-auto grid min-h-14 min-w-14 touch-none select-none place-items-center rounded-full bg-[#0b0e15]/75 px-4 text-[14px] font-semibold text-white ring-1 ring-white/20 active:bg-white/25'
  return (
    <div className="hidden font-city [@media(pointer:coarse)]:block">
      <div
        role="application"
        aria-label={driving ? 'Steering stick' : 'Walking stick'}
        onPointerDown={(e) => {
          id.current = e.pointerId
          e.currentTarget.setPointerCapture(e.pointerId)
          move(e)
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className="pointer-events-auto fixed bottom-7 left-5 z-20 grid size-32 touch-none select-none place-items-center rounded-full bg-[#0b0e15]/45 ring-1 ring-white/20"
      >
        <div ref={knob} className="size-14 rounded-full bg-white/80" />
      </div>
      <div className="fixed bottom-7 right-5 z-20 flex flex-col items-end gap-3">
        <button type="button" className={pad} onPointerDown={() => engine?.pulse()}>
          Shock
        </button>
        {driving && (
          <button type="button" className={pad} onClick={() => engine?.toggleFly()}>
            {flying ? 'Land' : 'Fly'}
          </button>
        )}
        {flying ? (
          <>
            <button type="button" className={pad} {...hold(1)}>
              Up
            </button>
            <button type="button" className={pad} {...hold(-1)}>
              Down
            </button>
          </>
        ) : driving ? (
          <button type="button" className={pad} onPointerDown={() => engine?.setHandbrake(true)} onPointerUp={() => engine?.setHandbrake(false)} onPointerCancel={() => engine?.setHandbrake(false)} onPointerLeave={() => engine?.setHandbrake(false)}>
            Brake
          </button>
        ) : (
          <>
            <button type="button" className={pad} aria-pressed={board} onClick={() => city.set({ board: !board })}>
              {board ? 'Walk' : 'Board'}
            </button>
            <button type="button" className={pad} onPointerDown={() => engine?.pressJump()}>
              Jump
            </button>
          </>
        )}
      </div>
    </div>
  )
}
