'use client'

import type { City, Tier, Weather } from '@/city/City'
import { PLACES } from '@/city/places'
import { city, useCity } from '@/city/store'
import { OWNER } from '@/lib/resume'
import { Markers, Streets } from './Minimap'
import { Credits } from './PlainPage'
import { Button, Close, PLATE, useDialog } from './ui'

/** The map: read a place without walking there, or travel straight to it. */
export function Directory({ engine, sound, onSound, onClose, onMusic, onAsk }: { engine: City | null; sound: boolean; onSound: () => void; onClose: () => void; onMusic: () => void; onAsk: () => void }) {
  const ref = useDialog<HTMLDivElement>(onClose)
  const visited = useCity((s) => s.visited)
  const quality = useCity((s) => s.quality)
  const weather = useCity((s) => s.weather)
  const go = (id: string) => {
    engine?.goTo(id)
    onClose()
  }
  return (
    <div ref={ref} tabIndex={-1} role="dialog" aria-label="Map" className={`sheet-in pointer-events-auto fixed inset-0 z-30 flex flex-col overflow-y-auto font-city outline-none md:inset-6 md:rounded-xl lg:inset-x-[max(1.5rem,calc(50vw-36rem))] ${PLATE}`}>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 bg-[#0b0e15] px-5 py-3 md:px-7">
        <h2 className="text-[24px] font-semibold [font-stretch:88%]">Map</h2>
        <Close onClick={onClose} />
      </header>
      <div className="grid flex-1 gap-6 px-5 pb-6 md:px-7 lg:grid-cols-[1.1fr_1fr]">
        <svg viewBox="-92 -92 184 192" className="mx-auto w-full max-w-[34rem] self-start" aria-hidden>
          <Streets />
          {PLACES.map((p) => (
            <g key={p.id} onClick={() => go(p.id)} className="cursor-pointer">
              <circle cx={p.x} cy={p.z} r={p.court * 0.72} fill={p.accent} fillOpacity={visited.includes(p.id) ? 0.4 : 0.12} stroke={p.accent} strokeWidth="1" />
              <text x={p.x} y={p.z + p.court * 0.72 + 6.4} textAnchor="middle" fill="#eef1f6" fontSize="5.4" fontWeight="600" stroke="#0b0e15" strokeWidth="1.6" paintOrder="stroke">
                {p.name}
              </text>
            </g>
          ))}
          <Markers engine={engine} scale={0.7} />
        </svg>
        <div>
          <div className="mb-4 grid grid-cols-2 gap-2.5">
            <Button
              kind="go"
              onClick={() => {
                onClose()
                engine?.startTour()
              }}
            >
              Fly the tour
            </Button>
            <Button
              onClick={() => {
                onClose()
                engine?.setPhoto(true)
              }}
            >
              Photo mode
            </Button>
          </div>
          <ul className="divide-y divide-white/10 border-y border-white/10">
            {PLACES.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: visited.includes(p.id) ? p.accent : 'transparent', boxShadow: `inset 0 0 0 2px ${p.accent}` }} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16.5px] font-semibold leading-tight">{p.name}</p>
                  <p className="truncate text-[14px] text-[#b4bcc9]">{p.holds}</p>
                </div>
                <Button
                  kind="bare"
                  className="px-2.5"
                  aria-label={`Read about ${p.name}`}
                  onClick={() => {
                    city.visit(p.id)
                    city.set({ map: false, panel: { place: p.id } })
                  }}
                >
                  Read
                </Button>
                <Button className="px-3" aria-label={`Travel to ${p.name}`} onClick={() => go(p.id)}>
                  Go
                </Button>
              </li>
            ))}
          </ul>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <Button onClick={onAsk}>Ask the guide</Button>
            <Button onClick={onMusic}>Music</Button>
            <Button aria-pressed={sound} onClick={onSound}>
              Sound {sound ? 'on' : 'off'}
            </Button>
            <Button href={OWNER.resumeUrl}>Résumé (PDF)</Button>
            <Button href="/read">Plain page</Button>
            <Button
              onClick={() => {
                engine?.tidy()
                onClose()
              }}
            >
              Reset the crates
            </Button>
          </div>
          <label className="mt-5 flex items-center justify-between gap-4 text-[15px] text-[#b4bcc9]">
            Weather
            <select value={weather} onChange={(e) => engine?.setWeather(e.target.value as Weather)} className="min-h-11 rounded-md bg-[#1a202b] px-3 text-[15px] text-white ring-1 ring-white/12 focus-visible:outline-2 focus-visible:outline-[#ffb35c]">
              <option value="clear">Always dry</option>
              <option value="showers">Showers now and then</option>
              <option value="rain">Rain</option>
            </select>
          </label>
          <label className="mt-3 flex items-center justify-between gap-4 text-[15px] text-[#b4bcc9]">
            Graphics (reloads the city)
            <select value={quality} onChange={(e) => engine?.setTier(e.target.value as Tier)} className="min-h-11 rounded-md bg-[#1a202b] px-3 text-[15px] text-white ring-1 ring-white/12 focus-visible:outline-2 focus-visible:outline-[#ffb35c]">
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
          <details className="mt-4">
            <summary className="cursor-pointer text-[15px] text-[#b4bcc9]">Credits</summary>
            <div className="mt-2">
              <Credits />
            </div>
          </details>
        </div>
      </div>
    </div>
  )
}
