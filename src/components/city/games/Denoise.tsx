'use client'

import { useEffect, useRef, useState } from 'react'
import { city } from '@/city/store'
import { Button } from '../ui'
import { Brief, GameShell, keepBest, Result, shuffle } from './shell'

/**
 * Denoise, after the synthetic pathology work at C1X.
 *
 * Six tissue classes, drawn by code as cartoons of themselves, buried in
 * Gaussian noise that lifts on the same x = sqrt(1 - s²)·image + s·noise curve
 * a diffusion model walks. They are sketches, not histology.
 */
const N = 120
type Draw = (g: CanvasRenderingContext2D) => void
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const fill = (g: CanvasRenderingContext2D, c: string) => {
  g.fillStyle = c
  g.fillRect(-N, -N, N * 2, N * 2)
}
const dot = (g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, ry = r, rot = 0) => {
  g.fillStyle = c
  g.beginPath()
  g.ellipse(x, y, r, ry, rot, 0, 7)
  g.fill()
}
const R = N * 0.75

const TISSUE: { name: string; hint: string; draw: Draw }[] = [
  {
    name: 'Fat',
    hint: 'big pale bubbles',
    draw(g) {
      fill(g, '#cf8fb4')
      for (let y = -R; y < R; y += 21) for (let x = -R; x < R; x += 24) dot(g, x + (Math.round(y / 21) % 2) * 12 + rnd(-2, 2), y + rnd(-2, 2), rnd(10.5, 12.4), '#fbf3f8', rnd(9.6, 11.4), rnd(0, 3))
    },
  },
  {
    name: 'Lymphocytes',
    hint: 'a crowd of small dark dots',
    draw(g) {
      fill(g, '#bd9bcb')
      for (let k = 0; k < 900; k++) dot(g, rnd(-R, R), rnd(-R, R), rnd(2.3, 3.3), Math.random() < 0.5 ? '#46286f' : '#5a3789')
    },
  },
  {
    name: 'Muscle',
    hint: 'long parallel fibres',
    draw(g) {
      fill(g, '#e593b4')
      for (let y = -R; y < R; y += 5) {
        g.strokeStyle = Math.random() < 0.5 ? '#c4658f' : '#f4bfd2'
        g.lineWidth = rnd(1.4, 3)
        g.beginPath()
        const a = rnd(1, 2.4)
        for (let x = -R; x <= R; x += 6) g.lineTo(x, y + Math.sin(x * 0.045 + y * 0.02) * 5 + Math.sin(x * 0.2) * a * 0.3)
        g.stroke()
      }
      for (let k = 0; k < 60; k++) dot(g, rnd(-R, R), rnd(-R, R), 4.6, '#6a3a80', 1.2)
    },
  },
  {
    name: 'Mucus',
    hint: 'pale, smeared, almost empty',
    draw(g) {
      fill(g, '#cdd5ee')
      for (let k = 0; k < 46; k++) {
        g.strokeStyle = ['#b3bde3', '#e4e9f8', '#bfb6df', '#dbe1f4'][k % 4]
        g.lineWidth = rnd(3, 9)
        const y = rnd(-R, R)
        g.beginPath()
        g.moveTo(-R, y)
        g.bezierCurveTo(-30, y + rnd(-60, 60), 30, y + rnd(-60, 60), R, y + rnd(-30, 30))
        g.stroke()
      }
    },
  },
  {
    name: 'Healthy lining',
    hint: 'neat, evenly spaced rings',
    draw(g) {
      fill(g, '#e9b7d0')
      for (let y = -R; y < R; y += 33)
        for (let x = -R; x < R; x += 35) {
          const cx = x + (Math.round(y / 33) % 2) * 17
          dot(g, cx, y, 14, '#c78fc0')
          for (let a = 0; a < 6.28; a += 0.4) dot(g, cx + Math.cos(a) * 12.2, y + Math.sin(a) * 12.2, 2.5, '#5d3487')
          dot(g, cx, y, 6.6, '#f9f0f6')
        }
    },
  },
  {
    name: 'Tumour',
    hint: 'crowded, lopsided glands',
    draw(g) {
      fill(g, '#cf8cb6')
      for (let k = 0; k < 24; k++) {
        const x = rnd(-R, R)
        const y = rnd(-R, R)
        const r = rnd(12, 26)
        const p = rnd(0, 6)
        const at = (a: number) => r * (1 + 0.32 * Math.sin(a * 3 + p) + 0.2 * Math.sin(a * 5 + p * 2))
        g.fillStyle = '#a55f9f'
        g.beginPath()
        for (let a = 0; a < 6.3; a += 0.2) g.lineTo(x + Math.cos(a) * at(a), y + Math.sin(a) * at(a))
        g.fill()
        for (let a = 0; a < 6.3; a += 1.5 / r) dot(g, x + Math.cos(a) * at(a) * rnd(0.74, 1), y + Math.sin(a) * at(a) * rnd(0.74, 1), rnd(2.2, 3.6), '#43236b')
        dot(g, x, y, r * 0.3, '#f4e4ef', r * 0.18, p)
      }
    },
  },
]
const ROUNDS = 6
const SECONDS = 15

function paint(draw: Draw) {
  const c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.translate(N / 2, N / 2)
  g.rotate(rnd(0, 6.28))
  draw(g)
  return g.getImageData(0, 0, N, N)
}

function gauss() {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random())
}

/** One slide coming out of the noise. Reports the noise left when stopped. */
function Slide({ tissue, stopped, noise }: { tissue: number; stopped: boolean; noise: React.RefObject<number> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const freeze = useRef(false)
  useEffect(() => {
    freeze.current = stopped
  }, [stopped])
  useEffect(() => {
    const g = ref.current!.getContext('2d')!
    const clean = paint(TISSUE[tissue].draw)
    const out = g.createImageData(N, N)
    const eps = Float32Array.from({ length: N * N * 3 }, gauss)
    let t = 0
    let last = performance.now()
    let raf = 0
    noise.current = 1
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // Once answered, the rest of the noise clears in half a second.
      t += freeze.current ? dt * SECONDS * 1.6 : dt
      const s = Math.max(0, 1 - t / SECONDS)
      if (!freeze.current) noise.current = s
      const k = Math.sqrt(1 - s * s)
      for (let i = 0, j = 0; i < out.data.length; i += 4) {
        for (let c = 0; c < 3; c++, j++) out.data[i + c] = ((k * (clean.data[i + c] / 127.5 - 1) + s * eps[j]) * 0.5 + 0.5) * 255
        out.data[i + 3] = 255
      }
      g.putImageData(out, 0, 0)
      if (bar.current) bar.current.style.transform = `scaleX(${s})`
      if (s > 0) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [tissue, noise])
  return (
    <div className="mx-auto w-full max-w-[min(26rem,46dvh)]">
      <canvas ref={ref} width={N} height={N} className="aspect-square w-full rounded-lg [image-rendering:pixelated]" role="img" aria-label="A slide emerging from noise" />
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div ref={bar} className="h-full origin-left bg-[#5b9dff]" />
      </div>
    </div>
  )
}

export function Denoise({ onClose }: { onClose: () => void }) {
  const [order, setOrder] = useState<{ tissue: number; options: number[] }[] | null>(null)
  const [i, setI] = useState(0)
  const [picks, setPicks] = useState<{ pick: number; noise: number }[]>([])
  const [best, setBest] = useState(0)
  const noise = useRef(1)
  const done = order !== null && i >= ROUNDS
  const now = order && !done ? order[i] : null
  const pick = picks[i]
  const points = (p: { pick: number; noise: number }, n: number) => (order && p.pick === order[n].tissue ? Math.round(20 + 80 * p.noise) : 0)
  const score = picks.reduce((s, p, n) => s + points(p, n), 0)

  const start = () => {
    const all = TISSUE.map((_, k) => k)
    setOrder(shuffle(all).map((t) => ({ tissue: t, options: shuffle([t, ...shuffle(all.filter((k) => k !== t)).slice(0, 3)]) })))
    setPicks([])
    setI(0)
  }
  const choose = (k: number) => setPicks((p) => (p.length > i ? p : [...p, { pick: k, noise: noise.current }]))
  const next = () => {
    if (i + 1 === ROUNDS) setBest(keepBest('denoise', score))
    setI(i + 1)
  }

  return (
    <GameShell title="Denoise" onClose={onClose} right={now ? `${score} points` : null}>
      {!order && (
        <Brief lead="Name the tissue before the noise clears." how="Each slide starts as pure static and sharpens over fifteen seconds. The earlier you call it, the more it’s worth. One guess a slide. These are cartoons drawn by code, not real slides." onStart={start}>
          <dl className="mt-6 grid gap-x-8 gap-y-2 text-[16px] sm:grid-cols-2">
            {TISSUE.map((t) => (
              <div key={t.name} className="flex gap-2">
                <dt className="font-semibold">{t.name}</dt>
                <dd className="text-[#b4bcc9]">{t.hint}</dd>
              </div>
            ))}
          </dl>
        </Brief>
      )}
      {now && (
        <div className="my-auto grid items-center gap-6 py-4 md:grid-cols-[1fr_16rem]">
          <Slide key={i} tissue={now.tissue} stopped={Boolean(pick)} noise={noise} />
          <div>
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-1">
              {now.options.map((k) => {
                const mark = pick ? (k === now.tissue ? 'outline-2 outline-[#5b9dff] !bg-[#5b9dff]/25' : k === pick.pick ? 'opacity-60 line-through' : 'opacity-45') : ''
                return (
                  <Button key={k} className={`min-h-14 ${mark}`} onClick={() => choose(k)}>
                    {TISSUE[k].name}
                  </Button>
                )
              })}
            </div>
            <div className="mt-4 min-h-28" role="status">
              {pick && (
                <>
                  <p className="text-[18px] font-semibold">
                    {pick.pick === now.tissue ? `Right, with ${Math.round(pick.noise * 100)}% noise left. +${points(pick, i)}` : `It was ${TISSUE[now.tissue].name.toLowerCase()}: ${TISSUE[now.tissue].hint}.`}
                  </p>
                  <Button key={i} kind="go" className="mt-4 min-w-32" autoFocus onClick={next}>
                    {i + 1 === ROUNDS ? 'Finish' : 'Next slide'}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {done && (
        <Result
          score={`${score}`}
          best={`Out of ${ROUNDS * 100}. Your best on this device: ${best}`}
          line={`You named ${picks.filter((p, n) => order && p.pick === order[n].tissue).length} of ${ROUNDS}.`}
          finding="The C1X model makes this walk itself: from static to a slide, 45,000 times. A classifier trained only on those images scored 90.1% on real tissue from a hospital it had never seen."
          onAgain={start}
          onPlace={() => city.set({ game: null, panel: { place: 'c1x' } })}
          placeLabel="Read about C1X"
        />
      )}
    </GameShell>
  )
}
