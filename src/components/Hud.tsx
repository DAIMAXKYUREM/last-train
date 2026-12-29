'use client'

import { useEffect, useState } from 'react'
import { ALL_SECTIONS, OWNER } from '@/lib/content'

/**
 * Everything overlaid on the canvas: title, navigation, hint, audio.
 *
 * The nav matters more than it looks. Six posters strung down a 13-metre car
 * means the far ones are small and easy to miss; the nav guarantees every
 * section is one click away regardless of where the camera has wandered.
 */
export function Hud({
  activeId,
  onSelect,
  dimmed,
}: {
  activeId: string | null
  onSelect: (id: string) => void
  dimmed: boolean
}) {
  const [hintGone, setHintGone] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setHintGone(true), 9000)
    const kill = () => setHintGone(true)
    window.addEventListener('pointerdown', kill, { once: true })
    return () => {
      clearTimeout(t)
      window.removeEventListener('pointerdown', kill)
    }
  }, [])

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-20 transition-opacity duration-500 ${
        dimmed ? 'opacity-35 md:opacity-100' : 'opacity-100'
      }`}
    >
      {/* Title block */}
      <header className="absolute left-5 top-5 md:left-10 md:top-9">
        <p className="font-mono text-[10px] tracking-[0.34em] text-white/40">
          23:47 — 終電 / LAST TRAIN
        </p>
        <h1 className="mt-2 text-2xl font-black leading-none tracking-tight text-white md:text-[2.1rem]">
          {OWNER.name}
        </h1>
        <p className="mt-1.5 text-[13px] text-white/55 md:text-sm">{OWNER.role}</p>
      </header>

      {/* Section nav */}
      <nav className="pointer-events-auto absolute left-6 top-1/2 hidden -translate-y-1/2 md:block md:left-10">
        <ul className="space-y-2.5">
          {ALL_SECTIONS.map((s, i) => {
            const active = activeId === s.id
            return (
              <li key={s.id}>
                <button
                  onClick={() => onSelect(active ? '' : s.id)}
                  className="group flex items-center gap-3 text-left"
                >
                  <span
                    className="h-px transition-all duration-300"
                    style={{
                      width: active ? 34 : 14,
                      backgroundColor: active ? s.accent : 'rgba(255,255,255,0.3)',
                    }}
                  />
                  <span
                    className="font-mono text-[11px] tracking-[0.18em] transition-colors"
                    style={{ color: active ? s.accent : 'rgba(255,255,255,0.5)' }}
                  >
                    {String(i + 1).padStart(2, '0')} {s.label.toUpperCase()}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Mobile nav. Sits below the title block, which runs to roughly 100px
          on a phone — anything higher and the chips collide with the role
          line. */}
      <nav className="pointer-events-auto absolute inset-x-0 top-[7.5rem] overflow-x-auto px-5 md:hidden">
        <ul className="flex gap-2 pb-2">
          {ALL_SECTIONS.map((s) => (
            <li key={s.id}>
              <button
                onClick={() => onSelect(activeId === s.id ? '' : s.id)}
                className="whitespace-nowrap rounded-full border px-3.5 py-1.5 font-mono text-[10px] tracking-[0.16em] transition"
                style={{
                  borderColor: activeId === s.id ? s.accent : 'rgba(255,255,255,0.16)',
                  color: activeId === s.id ? s.accent : 'rgba(255,255,255,0.55)',
                }}
              >
                {s.label.toUpperCase()}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* Interaction hint */}
      <p
        className={`absolute bottom-24 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] tracking-[0.28em] text-white/40 transition-opacity duration-700 md:bottom-10 ${
          hintGone ? 'opacity-0' : 'opacity-100'
        }`}
      >
        [ DRAG TO LOOK · CLICK A POSTER TO READ ]
      </p>

      {/* Bottom-right controls. Audio lives on the carriage TV now, so there is
          no ambience toggle here competing with it. */}
      <div className="pointer-events-auto absolute bottom-5 right-5 flex items-center gap-3 md:bottom-9 md:right-10 md:gap-4">
        {/* A full page load on purpose: it frees the carriage's graphics memory before the city asks for its own. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/#platform"
          className="rounded-full bg-[#ffb35c] px-4 py-2 font-mono text-[11px] font-bold tracking-[0.12em] text-[#1a1206] transition hover:bg-[#ffc988]"
        >
          ← STEP OFF
        </a>
        {OWNER.resumeUrl && (
          <a
            href={OWNER.resumeUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="font-mono text-[10px] tracking-[0.2em] text-white/45 transition hover:text-white"
          >
            RESUME ↓
          </a>
        )}
        <a
          href={`mailto:${OWNER.email}`}
          className="rounded-full border border-white/20 px-4 py-1.5 font-mono text-[10px] tracking-[0.2em] text-white/75 transition hover:border-white/60 hover:text-white"
        >
          SAY HELLO ↗
        </a>
      </div>
    </div>
  )
}
