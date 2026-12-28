'use client'

import { useEffect, useRef } from 'react'
import type { City, Frame } from '@/city/City'
import { PLACES, PLAZA_R, RING, ROAD_HALF } from '@/city/places'
import { useCity } from '@/city/store'

/** The street plan, drawn from the same data the ground shader uses. */
export function Streets() {
  return (
    <>
      <circle r={RING.r} fill="none" stroke="#3a4456" strokeWidth={RING.half * 2} />
      {PLACES.filter((p) => p.id !== 'reactor').map((p) => {
        const d = Math.hypot(p.x, p.z)
        return <line key={p.id} x1={(p.x * (PLAZA_R - 1)) / d} y1={(p.z * (PLAZA_R - 1)) / d} x2={(p.x * (d - p.court)) / d} y2={(p.z * (d - p.court)) / d} stroke="#3a4456" strokeWidth={ROAD_HALF * 2} />
      })}
    </>
  )
}

/** You, the cars and the next gate: moved straight in the DOM, sixty times a second. */
export function Markers({ engine, scale = 1 }: { engine: City | null; scale?: number }) {
  const you = useRef<SVGGElement>(null)
  const cars = useRef<SVGGElement>(null)
  const gate = useRef<SVGCircleElement>(null)
  useEffect(() => {
    if (!engine) return
    const f = (s: Frame) => {
      you.current?.setAttribute('transform', `translate(${s.x} ${s.z}) rotate(${180 - (s.yaw * 180) / Math.PI})`)
      s.cars.forEach((c, i) => cars.current?.children[i]?.setAttribute('transform', `translate(${c[0]} ${c[1]})`))
      if (gate.current) {
        gate.current.style.display = s.target ? '' : 'none'
        if (s.target) gate.current.setAttribute('transform', `translate(${s.target[0]} ${s.target[1]})`)
      }
    }
    engine.frame.add(f)
    return () => {
      engine.frame.delete(f)
    }
  }, [engine])
  return (
    <>
      <g ref={cars}>
        {[0, 1, 2].map((i) => (
          <g key={i} transform="translate(999 999)">
            <rect x={-2.6 * scale} y={-2.6 * scale} width={5.2 * scale} height={5.2 * scale} rx={1.2 * scale} fill="#dfe6f0" stroke="#0b0e15" strokeWidth={1.2 * scale} />
          </g>
        ))}
      </g>
      <circle ref={gate} r={4.5 * scale} fill="none" stroke="#ffb35c" strokeWidth={2.4 * scale} style={{ display: 'none' }} />
      <g ref={you}>
        <path d="M0 -7 L5 5.5 L0 2.8 L-5 5.5 Z" transform={`scale(${scale})`} fill="#fff" stroke="#0b0e15" strokeWidth="1.4" strokeLinejoin="round" />
      </g>
    </>
  )
}

export function Minimap({ engine, onOpen }: { engine: City | null; onOpen: () => void }) {
  const visited = useCity((s) => s.visited)
  return (
    <button type="button" onClick={onOpen} aria-label="Open the map" className="pointer-events-auto group flex items-end gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffb35c]">
      <svg viewBox="-94 -94 188 188" className="size-36 rounded-lg bg-[#0b0e15]/85 ring-1 ring-white/12 transition group-hover:ring-white/35" aria-hidden>
        <Streets />
        {PLACES.map((p) => (
          <circle key={p.id} cx={p.x} cy={p.z} r={7} fill={visited.includes(p.id) ? p.accent : '#0b0e15'} stroke={p.accent} strokeWidth="2.6" />
        ))}
        <Markers engine={engine} scale={1.25} />
      </svg>
      <span className="pb-1 text-[14px] leading-tight text-[#dde2ea] [text-shadow:0_1px_6px_#000]">
        {visited.length} of {PLACES.length}
        <br />
        places visited
      </span>
    </button>
  )
}
