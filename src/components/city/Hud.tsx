'use client'

import { useEffect, useRef, useState } from 'react'
import type { City, Frame } from '@/city/City'
import { PLACES, type Place } from '@/city/places'
import { city, useCity } from '@/city/store'
import { OWNER } from '@/lib/resume'
import { Minimap } from './Minimap'
import { Toast } from './Toast'
import { TourCard } from './TourCard'
import { Button, Key, PLATE } from './ui'

const SHADOW = '[text-shadow:0_1px_10px_rgba(0,0,0,0.85)]'

export function Hud({ engine, sound, onSound, onAsk, onMusic, quiet }: { engine: City | null; sound: boolean; onSound: () => void; onAsk: () => void; onMusic: () => void; quiet: boolean }) {
  const race = useCity((s) => s.race.state)
  const touring = useCity((s) => s.tour !== null)
  return (
    <div className={`pointer-events-none fixed inset-0 z-20 font-city text-[#eef1f6] transition-opacity duration-300 ${quiet ? 'opacity-0 [&_*]:!pointer-events-none' : ''}`} inert={quiet}>
      <div className={`absolute left-4 top-4 md:left-6 md:top-5 ${SHADOW}`}>
        <p className="text-[19px] font-semibold leading-tight [font-stretch:90%] md:text-[22px]">{OWNER.name}</p>
        <p className="text-[14px] text-[#dde2ea] md:text-[15px]">{OWNER.role}</p>
      </div>
      <nav aria-label="City" className="absolute right-3 top-3 flex gap-2 md:right-5 md:top-5">
        {/* Wrapped, because a button's own display would win over `hidden`. On phones these live in the map. */}
        <span className="hidden md:contents">
          <Button kind="hud" aria-pressed={sound} onClick={onSound}>
            Sound {sound ? 'on' : 'off'}
          </Button>
          <Button kind="hud" onClick={onMusic}>
            Music
          </Button>
          <Button kind="hud" onClick={onAsk}>
            Ask the guide <Key>Q</Key>
          </Button>
        </span>
        {!touring && race === 'idle' && (
          <span className="hidden md:contents">
            <Button kind="hud" onClick={() => engine?.startTour()}>
              Tour <Key>T</Key>
            </Button>
          </span>
        )}
        <span className="hidden lg:contents">
          <Button kind="hud" onClick={() => engine?.setPhoto(true)}>
            Photo <Key>P</Key>
          </Button>
          <Button kind="hud" href={OWNER.resumeUrl}>
            Résumé
          </Button>
        </span>
        <span className="contents md:hidden">
          <Button kind="hud" className="px-3.5" aria-label="Ask the guide" onClick={onAsk}>
            Ask
          </Button>
        </span>
        <Button kind="hud" onClick={() => city.set({ map: true })}>
          Map
          <span className="hidden md:inline">
            <Key>M</Key>
          </span>
        </Button>
      </nav>
      {touring ? (
        <TourCard engine={engine} />
      ) : (
        <>
          <div className="absolute bottom-5 left-5 hidden [@media(pointer:fine)]:block">
            <Minimap engine={engine} onOpen={() => city.set({ map: true })} />
          </div>
          {race === 'idle' && <PlaceName engine={engine} />}
          <Prompt engine={engine} />
          <RaceHud engine={engine} />
          <Drive engine={engine} />
          <Hints />
          {race === 'idle' && <Toast />}
        </>
      )}
    </div>
  )
}

/** The name of wherever you just walked into. */
function PlaceName({ engine }: { engine: City | null }) {
  const [place, setPlace] = useState<Place | null>(null)
  const at = useRef<string | null>(null)
  useEffect(() => {
    if (!engine) return
    const f = (s: Frame) => {
      const p = PLACES.find((q) => Math.hypot(q.x - s.x, q.z - s.z) < q.court + 1) ?? null
      if ((p?.id ?? null) === at.current) return
      at.current = p?.id ?? null
      setPlace(p)
    }
    engine.frame.add(f)
    return () => {
      engine.frame.delete(f)
    }
  }, [engine])
  if (!place) return null
  return (
    <div key={place.id} className={`place-name absolute inset-x-0 top-[15%] text-center ${SHADOW}`} role="status">
      <p className="text-[36px] font-semibold leading-none [font-stretch:85%] md:text-[56px]">{place.name}</p>
      <p className="mt-2 text-[16px] md:text-[19px]" style={{ color: place.accent }}>
        {place.holds}
      </p>
    </div>
  )
}

function Prompt({ engine }: { engine: City | null }) {
  const zone = useCity((s) => s.zone)
  if (!zone) return null
  return (
    <div className="absolute inset-x-0 bottom-[15.5rem] flex justify-center md:bottom-14">
      <Button key={zone.id} kind="go" className="sign-on min-h-12 px-5 text-[17px] shadow-[0_8px_30px_rgba(0,0,0,0.5)]" onClick={() => engine?.interact()}>
        <span className="hidden [@media(pointer:fine)]:inline">
          <kbd className="mr-1 inline-flex size-6 items-center justify-center rounded-[4px] bg-black/20 font-city text-[14px]">E</kbd>
        </span>
        {zone.label}
      </Button>
    </div>
  )
}

function Hints() {
  const driving = useCity((s) => s.driving)
  const board = useCity((s) => s.board)
  const flying = useCity((s) => s.flying)
  const rows: [string[], string][] = flying
    ? [[['W', 'S'], 'forward and back'], [['A', 'D'], 'turn'], [['Space'], 'climb'], [['Shift'], 'descend'], [['F'], 'shockwave'], [['R'], 'land']]
    : driving
    ? [[['W', 'S'], 'drive and reverse'], [['A', 'D'], 'steer'], [['Space'], 'handbrake'], [['F'], 'shockwave'], [['R'], 'take off'], [['E'], 'get out']]
    : [[['W', 'A', 'S', 'D'], board ? 'ride' : 'walk'], [['Shift'], board ? 'step off the board' : 'hoverboard'], [['Space'], 'jump'], [['F'], 'shockwave'], [['E'], 'read, play, drive']]
  return (
    <dl className={`absolute bottom-5 right-6 hidden space-y-1.5 text-[14px] text-[#dde2ea] [@media(pointer:fine)]:block ${SHADOW}`}>
      {rows.map(([keys, what]) => (
        <div key={what} className="flex items-center justify-end gap-2">
          <dd>{what}</dd>
          <dt className="flex gap-1">
            {keys.map((k) => (
              <Key key={k}>{k}</Key>
            ))}
          </dt>
        </div>
      ))}
    </dl>
  )
}

function Drive({ engine }: { engine: City | null }) {
  const driving = useCity((s) => s.driving)
  const flying = useCity((s) => s.flying)
  const n = useRef<HTMLSpanElement>(null)
  const up = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!engine || !driving) return
    const f = (s: Frame) => {
      if (n.current) n.current.textContent = String(Math.round(s.speed * 3.6))
      if (up.current) up.current.textContent = String(Math.max(0, Math.round(s.alt)))
    }
    engine.frame.add(f)
    return () => {
      engine.frame.delete(f)
    }
  }, [engine, driving])
  if (!driving) return null
  return (
    <p className={`absolute inset-x-0 bottom-7 text-center md:bottom-28 ${SHADOW}`}>
      <span ref={n} className="text-[30px] md:text-[44px] font-semibold leading-none tabular-nums [font-stretch:85%]">
        0
      </span>
      <span className="ml-1.5 text-[16px] text-[#dde2ea]">km/h</span>
      {flying && (
        // Between the thumbs on a phone there is only room for one above the other.
        <span className="block md:ml-6 md:inline">
          <span ref={up} className="text-[30px] font-semibold leading-none tabular-nums [font-stretch:85%] md:text-[44px]">
            0
          </span>
          <span className="ml-1.5 text-[16px] text-[#dde2ea]">m up</span>
        </span>
      )}
    </p>
  )
}

function RaceHud({ engine }: { engine: City | null }) {
  const race = useCity((s) => s.race)
  const clock = useRef<HTMLSpanElement>(null)
  const arrow = useRef<SVGSVGElement>(null)
  const live = race.state === 'count' || race.state === 'run'
  useEffect(() => {
    if (!engine || !live) return
    const f = (s: Frame) => {
      if (clock.current) clock.current.textContent = s.clock.toFixed(1)
      if (arrow.current && s.target) {
        const heading = Math.atan2(s.target[0] - s.x, s.target[1] - s.z)
        arrow.current.style.transform = `rotate(${(-(heading - s.camYaw - Math.PI) * 180) / Math.PI}deg)`
      }
    }
    engine.frame.add(f)
    return () => {
      engine.frame.delete(f)
    }
  }, [engine, live])
  if (race.state === 'idle') return null
  if (race.state === 'done')
    return (
      <div className="absolute inset-0 grid place-items-center">
        <div className={`sheet-in pointer-events-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl p-7 ${PLATE}`} role="dialog" aria-label="Night Courier result">
          <p className="text-[64px] font-semibold leading-none tabular-nums [font-stretch:85%]">{race.time.toFixed(1)} s</p>
          <p className="mt-3 text-[20px] font-medium">{race.gate === race.gates ? (race.medal ? `Delivered. ${race.medal} medal.` : 'Delivered.') : 'Submissions closed before you got there.'}</p>
          <p className="mt-1 text-[15px] text-[#b4bcc9]">{race.best ? `Your best on this device: ${race.best.toFixed(1)} s` : `You reached gate ${race.gate} of ${race.gates}.`}</p>
          <div className="mt-6 flex gap-3">
            <Button kind="go" autoFocus onClick={() => engine?.startCourier()}>
              Race again
            </Button>
            <Button onClick={() => engine?.stopCourier()}>Done</Button>
          </div>
        </div>
      </div>
    )
  return (
    <>
      <div className={`absolute inset-x-0 top-20 flex items-center justify-center gap-5 md:top-6 ${SHADOW}`}>
        <svg ref={arrow} viewBox="-10 -10 20 20" className="size-10" aria-hidden>
          <path d="M0 -9 L7 7 L0 3.4 L-7 7 Z" fill="#ffb35c" />
        </svg>
        <p className="tabular-nums">
          <span ref={clock} className="text-[44px] font-semibold leading-none [font-stretch:85%]">
            0.0
          </span>
          <span className="ml-2 text-[16px] text-[#dde2ea]">
            gate {Math.min(race.gate + 1, race.gates)} of {race.gates}
          </span>
        </p>
        <Button kind="hud" onClick={() => engine?.stopCourier()}>
          Quit
        </Button>
      </div>
      {race.state === 'count' && (
        <div className={`absolute inset-0 grid place-content-center text-center ${SHADOW}`}>
          <p key={race.count} className="sign-on text-[140px] font-semibold leading-none">
            {race.count}
          </p>
          <p className="text-[18px]">Carry the camera-ready paper to the Archive before submissions close.</p>
        </div>
      )}
    </>
  )
}
