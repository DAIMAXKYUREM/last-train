'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { City, Frame } from '@/city/City'
import { city, useCity } from '@/city/store'
import { Sound } from '@/city/sound'
import { RadioPanel } from '@/components/RadioPanel'
import { useRadio } from '@/lib/radio'
import { useAgentChat } from '@/lib/useAgentChat'
import { useDeviceTier } from '@/lib/useDeviceTier'
import { Directory } from './Directory'
import { GuideChat } from './GuideChat'
import { Hud } from './Hud'
import { Intro } from './Intro'
import { Touch } from './Joystick'
import { Photo } from './Photo'
import { PlacePanel } from './PlacePanel'
import { PlainPage } from './PlainPage'

const Trust = dynamic(() => import('./games/Trust').then((m) => m.Trust), { ssr: false })
const Denoise = dynamic(() => import('./games/Denoise').then((m) => m.Denoise), { ssr: false })
const ZeroShot = dynamic(() => import('./games/ZeroShot').then((m) => m.ZeroShot), { ssr: false })

const OPENER = 'I know the work behind every building here. Ask me about any of it.'

export function CityExperience() {
  const device = useDeviceTier()
  const failed = useCity((s) => s.failed)
  const [anyway, setAnyway] = useState(false)
  // Asked for less motion, or cannot draw it: start on the page, offer the city.
  if (failed) return <PlainPage note="This device couldn’t keep the 3D city running, so here is everything in it." />
  if (device?.tier === 'fallback' && !anyway) return <PlainPage onEnter={device.reducedMotion ? () => setAnyway(true) : undefined} />
  return <Walk phone={device === null ? null : device.tier === 'lite'} />
}

function Walk({ phone }: { phone: boolean | null }) {
  const host = useRef<HTMLDivElement>(null)
  const [engine, setEngine] = useState<City | null>(null)
  const phase = useCity((s) => s.phase)
  const panel = useCity((s) => s.panel)
  const game = useCity((s) => s.game)
  const map = useCity((s) => s.map)
  const photo = useCity((s) => s.photo)
  const touring = useCity((s) => s.tour !== null)
  const radio = useRadio()
  const chat = useAgentChat(OPENER)
  const [sound, setSound] = useState(false)

  useEffect(() => {
    if (phone === null) return
    let live: City | null = null
    let gone = false
    import('@/city/City')
      .then(({ City, pickTier }) => {
        if (gone || !host.current) return
        live = new City(host.current, pickTier(phone))
        if (process.env.NODE_ENV === 'development') (window as unknown as { __city: City }).__city = live
        setEngine(live)
        return live.load()
      })
      .catch((e) => {
        console.error(e)
        if (!gone) city.set({ failed: true })
      })
    document.body.classList.add('overflow-hidden')
    return () => {
      gone = true
      document.body.classList.remove('overflow-hidden')
      live?.dispose()
      setEngine(null)
      city.reset()
    }
  }, [phone])

  // Coming back off the old train: you are already on the platform, so no opening screen.
  useEffect(() => {
    if (phase !== 'intro' || window.location.hash !== '#platform') return
    window.history.replaceState(null, '', window.location.pathname)
    engine?.begin()
  }, [phase, engine])

  useEffect(() => {
    if (!sound || !engine) return
    const s = new Sound()
    const f = (x: Frame) => {
      const st = city.get()
      s.frame(x, st.driving ? 'car' : st.board ? 'board' : 'walk')
    }
    engine.frame.add(f)
    return () => {
      engine.frame.delete(f)
      s.close()
    }
  }, [sound, engine])

  const talking = chat.open
  useEffect(() => {
    engine?.setTalking(talking)
    const wide = window.innerWidth >= 768
    engine?.setInset(!wide ? 0 : panel ? 500 : talking ? 420 : touring ? -Math.min(460, window.innerWidth * 0.32) : 0)
  }, [engine, panel, talking, touring])

  const setChat = chat.setOpen
  const ask = useCallback(() => {
    city.set({ map: false, panel: null })
    setChat(true)
  }, [setChat])
  const setRadio = radio.setOpen
  const music = useCallback(() => {
    city.set({ map: false })
    setRadio(true)
  }, [setRadio])

  useEffect(() => {
    if (phase !== 'play') return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) return
      const s = city.get()
      if (s.game || s.photo) return
      if (e.key === 'm' || e.key === 'M') city.set({ map: !s.map, panel: null })
      if ((e.key === 't' || e.key === 'T') && !s.map && !s.panel && s.race.state === 'idle') engine?.startTour()
      if ((e.key === 'p' || e.key === 'P') && !s.map && !s.panel) engine?.setPhoto(true)
      if ((e.key === 'q' || e.key === 'Q') && !s.map) {
        // Otherwise the letter lands in the box it just focused.
        e.preventDefault()
        ask()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, ask, engine])

  const quit = () => city.set({ game: null })
  return (
    <>
      <div ref={host} className="fixed inset-0 bg-[#0b0e15]" />
      {phase === 'play' && (
        <>
          <Hud engine={engine} sound={sound} onSound={() => setSound(!sound)} onAsk={ask} onMusic={music} quiet={Boolean(panel || game || map || talking || photo)} />
          {!panel && !game && !map && !talking && !photo && !touring && <Touch engine={engine} />}
          <Photo engine={engine} />
          {panel && <PlacePanel key={panel.place + panel.focus} place={panel.place} focus={panel.focus} onClose={() => city.set({ panel: null })} />}
          {map && <Directory engine={engine} sound={sound} onSound={() => setSound(!sound)} onClose={() => city.set({ map: false })} onMusic={music} onAsk={ask} />}
          {talking && !game && <GuideChat chat={chat} />}
          {game === 'trust' && <Trust onClose={quit} />}
          {game === 'denoise' && <Denoise onClose={quit} />}
          {game === 'zeroshot' && <ZeroShot onClose={quit} />}
          <RadioPanel radio={radio} title="Music" />
        </>
      )}
      <Intro
        onEnter={() => engine?.begin()}
        onTour={() => {
          engine?.begin()
          engine?.startTour()
        }}
      />
    </>
  )
}
