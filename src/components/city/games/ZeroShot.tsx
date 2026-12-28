'use client'

import { useEffect, useRef, useState } from 'react'
import { city } from '@/city/store'
import { Brief, GameShell, keepBest, Result, shuffle } from './shell'

/**
 * Zero-Shot, after the NIT Durgapur work: name an animal nobody has shown you,
 * from its attributes alone. Tag the right one before the clock runs out.
 */
const ATTR = {
  coat: ['plain', 'spotted', 'striped'],
  horns: ['no horns', 'one horn', 'two horns'],
  tail: ['no tail', 'a long tail', 'a bushy tail'],
  legs: ['two legs', 'four legs', 'six legs'],
  neck: ['a short neck', 'a long neck'],
} as const
type Key = keyof typeof ATTR
type Beast = Record<Key, number> & { hue: number }
const KEYS = Object.keys(ATTR) as Key[]
const NAMES = ['vorrel', 'tamsik', 'quillop', 'drevin', 'mossarn', 'yelph', 'brontik', 'sarrow', 'pellick', 'ondrel', 'krimble', 'zanto', 'fennock', 'lurrin']
const SECONDS = 40
const pick = (n: number) => Math.floor(Math.random() * n)

type Round = { name: string; asks: Key[]; beasts: Beast[]; target: number }

function deal(level: number): Round {
  const beast = (): Beast => ({ coat: pick(3), horns: pick(3), tail: pick(3), legs: pick(3), neck: pick(2), hue: pick(6) * 58 + 12 })
  const goal = beast()
  const asks = shuffle(KEYS).slice(0, level < 3 ? 2 : 3)
  const others = Array.from({ length: Math.min(8, 4 + level) }, (_, k) => {
    // Near misses: right in every way but one or two of the things you were told.
    const b = { ...beast(), ...(k % 3 === 2 ? {} : Object.fromEntries(asks.map((a) => [a, goal[a]]))) } as Beast
    const off = asks[pick(asks.length)]
    b[off] = (goal[off] + 1 + pick(ATTR[off].length - 1)) % ATTR[off].length
    return b
  })
  const beasts = shuffle([goal, ...others])
  return { name: NAMES[pick(NAMES.length)], asks, beasts, target: beasts.indexOf(goal) }
}

function Creature({ b, id }: { b: Beast; id: string }) {
  const main = `hsl(${b.hue} 62% 66%)`
  const dark = `hsl(${b.hue} 48% 34%)`
  const legs = [2, 4, 6][b.legs]
  const hx = b.neck ? 92 : 86
  const hy = b.neck ? 18 : 42
  return (
    <svg viewBox="0 0 120 100" className="size-full overflow-visible" aria-hidden>
      <defs>
        <clipPath id={id}>
          <ellipse cx="56" cy="58" rx="29" ry="18" />
        </clipPath>
      </defs>
      {b.tail === 1 && <path d="M30 54 C12 50 14 28 4 24" fill="none" stroke={main} strokeWidth="5" strokeLinecap="round" />}
      {b.tail === 2 && <path d="M32 54 C20 52 20 42 12 34 C2 30 -2 44 6 52 C12 60 24 62 32 58 Z" fill={dark} />}
      {Array.from({ length: legs }, (_, k) => {
        const x = legs === 2 ? 48 + k * 16 : 35 + (k * 42) / (legs - 1)
        return <path key={k} d={`M${x} 66 V90 h4`} fill="none" stroke={k % 2 ? dark : main} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      })}
      <path d={`M76 54 L${hx} ${hy}`} stroke={main} strokeWidth="13" strokeLinecap="round" />
      <ellipse cx="56" cy="58" rx="29" ry="18" fill={main} />
      <g clipPath={`url(#${id})`} fill={dark}>
        {b.coat === 1 && [[38, 52], [50, 63], [60, 48], [72, 60], [44, 71], [30, 62], [64, 70], [80, 50]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="4.4" />)}
        {b.coat === 2 && [32, 43, 54, 65, 76].map((x) => <rect key={x} x={x} y="38" width="5" height="42" transform={`rotate(12 ${x} 58)`} />)}
      </g>
      {b.horns === 1 && <path d={`M${hx} ${hy - 9} l5 -17 l5 18 Z`} fill="#f3ead2" />}
      {b.horns === 2 && <path d={`M${hx - 7} ${hy - 7} l-4 -16 l10 14 Z M${hx + 5} ${hy - 9} l9 -14 l0 17 Z`} fill="#f3ead2" />}
      <ellipse cx={hx + 3} cy={hy} rx="14" ry="11" fill={main} />
      <circle cx={hx + 8} cy={hy - 2} r="2.6" fill="#10131b" />
    </svg>
  )
}

const say = (b: Beast, keys: Key[]) => keys.map((k) => ATTR[k][b[k]]).join(', ')

export function ZeroShot({ onClose }: { onClose: () => void }) {
  const [round, setRound] = useState<Round | null>(null)
  const [found, setFound] = useState(0)
  const [over, setOver] = useState(false)
  const [note, setNote] = useState('')
  const [best, setBest] = useState(0)
  const field = useRef<HTMLDivElement>(null)
  const clock = useRef<HTMLSpanElement>(null)
  const left = useRef(SECONDS)
  const hits = useRef(0)

  // The clock runs across rounds.
  const running = round !== null && !over
  useEffect(() => {
    if (!running) return
    let last = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      left.current -= (now - last) / 1000
      last = now
      if (clock.current) clock.current.textContent = `${Math.max(0, left.current).toFixed(1)} s`
      if (left.current <= 0) {
        setBest(keepBest('zeroshot', hits.current))
        setOver(true)
      }
    }, 100)
    return () => clearInterval(id)
  }, [running])

  // Herd movement, straight to the DOM.
  useEffect(() => {
    const el = field.current
    if (!running || !el || !round) return
    const kids = [...el.children] as HTMLElement[]
    const W = () => el.clientWidth
    const H = () => el.clientHeight
    const size = kids[0]?.offsetWidth ?? 100
    const cols = Math.max(2, Math.floor(W() / (size * 1.12)))
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const speed = calm ? 0 : 26 + hits.current * 5
    const rows = Math.ceil(kids.length / cols)
    const s = kids.map((_, k) => {
      const a = Math.random() * 6.28
      return { x: ((k % cols) + 0.5) * (W() / cols) - size / 2, y: (Math.floor(k / cols) + 0.5) * (H() / rows) - size / 2, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed * 0.7 }
    })
    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      s.forEach((q, k) => {
        q.x += q.vx * dt
        q.y += q.vy * dt
        if (q.x < 0 || q.x > W() - size) q.vx = Math.abs(q.vx) * (q.x < 0 ? 1 : -1)
        if (q.y < 0 || q.y > H() - size) q.vy = Math.abs(q.vy) * (q.y < 0 ? 1 : -1)
        q.x = Math.max(0, Math.min(W() - size, q.x))
        q.y = Math.max(0, Math.min(H() - size, q.y))
        kids[k].style.transform = `translate(${q.x}px, ${q.y}px)`
        ;(kids[k].firstElementChild as HTMLElement).style.transform = q.vx < 0 ? 'scaleX(-1)' : ''
      })
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [round, running])

  const start = () => {
    left.current = SECONDS
    hits.current = 0
    setFound(0)
    setNote('')
    setOver(false)
    setRound(deal(0))
  }
  const tag = (k: number) => {
    if (!round || over) return
    if (k === round.target) {
      hits.current++
      left.current += 1.5
      setFound(hits.current)
      setNote(`That’s a ${round.name}.`)
      setRound(deal(hits.current))
    } else {
      left.current -= 3
      setNote(`Not that one: it’s ${say(round.beasts[k], round.asks)}. Three seconds gone.`)
    }
  }

  return (
    <GameShell title="Zero-Shot" onClose={onClose} right={running ? <><span className="mr-5">{found} named</span><span ref={clock}>{SECONDS}.0 s</span></> : null}>
      {!round && <Brief lead="You’ve never seen these animals. Pick them out anyway." how={`You get a made-up name and a description. Tag the one animal that fits every part of it. ${SECONDS} seconds on the clock, a little back for each one you name, three seconds lost for each mistake.`} onStart={start} />}
      {running && round && (
        <>
          <p className="text-[21px] font-medium leading-snug md:text-[28px]">
            Find the {round.name}: <span className="font-semibold text-[#b9f06a]">{say(round.beasts[round.target], round.asks)}</span>
          </p>
          <p className="mt-1 min-h-6 text-[15.5px] text-[#b4bcc9]" role="status">
            {note}
          </p>
          <div ref={field} className="relative mt-3 min-h-80 flex-1 overflow-hidden rounded-lg bg-[#141b22]">
            {round.beasts.map((b, k) => (
              <button key={`${found}-${k}`} type="button" onClick={() => tag(k)} aria-label={`Animal: ${say(b, KEYS)}`} className="absolute left-0 top-0 size-24 rounded-lg p-1 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#b9f06a] md:size-36">
                <span className="block size-full">
                  <Creature b={b} id={`beast-${k}`} />
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      {over && (
        <Result
          score={`${found}`}
          best={`Your best on this device: ${best}`}
          line={found === 1 ? 'One animal named from a description alone.' : `${found} animals named from descriptions alone.`}
          finding="That is zero-shot learning: linking what something looks like to words about it, so a class with no training images can still be recognised. The framework built at NIT Durgapur reached 65.5% top-1 on unseen animals, 6 points over its baseline."
          onAgain={start}
          onPlace={() => city.set({ game: null, panel: { place: 'nit' } })}
          placeLabel="Read about NIT Durgapur"
        />
      )}
    </GameShell>
  )
}
