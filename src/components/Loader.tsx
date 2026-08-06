'use client'

import { useEffect, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { OWNER } from '@/lib/content'

const STAGES = [
  'CHECKING THE TIMETABLE',
  'COUPLING CARRIAGES',
  'STRINGING THE OVERHEAD LINE',
  'DIMMING THE CARRIAGE LIGHTS',
  'LEAVING THE PLATFORM',
]

const MIN_MS = 1800

/**
 * Preloader.
 *
 * Almost nothing in this scene is a downloaded file, so drei's asset progress
 * finishes near-instantly. The real wait is WebGL context creation, shader
 * compilation, and generating the canvas textures — none of which report
 * progress. So the bar is paced against a floor and only dismissed once the
 * scene has actually put a frame on screen. The stage captions are flavour,
 * but the wait they cover is real.
 */
export function Loader({ ready }: { ready: boolean }) {
  const { progress } = useProgress()
  const [stage, setStage] = useState(0)
  const [floorDone, setFloorDone] = useState(false)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setFloorDone(true), MIN_MS)
    const i = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), MIN_MS / STAGES.length)
    return () => {
      clearTimeout(t)
      clearInterval(i)
    }
  }, [])

  const done = ready && floorDone

  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setGone(true), 700)
    return () => clearTimeout(t)
  }, [done])

  if (gone) return null

  const shown = done ? 100 : Math.min(96, Math.max(progress, (stage / STAGES.length) * 100))

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0a0e17] transition-opacity duration-700 ${
        done ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <p className="font-mono text-[10px] tracking-[0.4em] text-white/35">23:47</p>

      <h1 className="mt-4 text-center text-2xl font-black tracking-tight text-white md:text-3xl">
        {OWNER.name}
      </h1>
      <p className="mt-1.5 font-mono text-[10px] tracking-[0.3em] text-white/40">
        終電 / LAST TRAIN
      </p>

      <div className="mt-10 h-px w-56 overflow-hidden bg-white/12 md:w-72">
        <div
          className="h-full bg-amber-300/80 transition-[width] duration-500 ease-out"
          style={{ width: `${shown}%` }}
        />
      </div>

      <p className="mt-5 h-4 font-mono text-[10px] tracking-[0.26em] text-white/45">
        {done ? 'DOORS CLOSING' : STAGES[stage]}
      </p>
    </div>
  )
}
