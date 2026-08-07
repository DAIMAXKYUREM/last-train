'use client'

import { useEffect, useState } from 'react'
import type { Section } from '@/lib/content'

/**
 * Projects as the in-car LCD advert screen.
 *
 * The pair of screens above a train's doors alternates between route
 * information and advertising, cycling on a timer. Projects fit that exactly:
 * one at a time, full-bleed, rotating — and the format gives each one the whole
 * screen instead of a row in a list.
 *
 * Auto-advances, but any manual interaction stops the timer for good. Nothing
 * is more annoying than a carousel that moves while you are reading it.
 */

const DWELL_MS = 8000

export function ProjectsLCD({ section, onClose }: { section: Section; onClose: () => void }) {
  const [index, setIndex] = useState(0)
  const [auto, setAuto] = useState(true)
  const count = section.entries.length

  useEffect(() => {
    if (!auto || count < 2) return
    // setState inside the interval callback, not in the effect body — this is
    // an async tick, not a cascading render.
    const id = setInterval(() => setIndex((i) => (i + 1) % count), DWELL_MS)
    return () => clearInterval(id)
  }, [auto, count])

  const go = (i: number) => {
    setAuto(false)
    setIndex(((i % count) + count) % count)
  }

  const entry = section.entries[index]
  const accent = section.accent

  return (
    <div className="relative flex h-full w-full flex-col justify-start overflow-y-auto bg-[#0c0e13] px-5 py-10 md:px-10 md:py-12 md:[justify-content:safe_center]">
      <button
        onClick={onClose}
        className="absolute right-6 top-6 z-20 font-mono text-[11px] tracking-[0.2em] text-white/40 transition hover:text-white md:right-10 md:top-9"
      >
        CLOSE ✕
      </button>

      <div className="mx-auto w-full max-w-5xl">
        <header className="mb-4 md:mb-6">
          <p className="font-mono text-[10px] tracking-[0.3em] text-white/30 md:text-[11px] md:tracking-[0.34em]">
            車内案内表示器
          </p>
          <h2 className="mt-1 text-[25px] font-black leading-[1.05] tracking-tight text-white md:mt-1.5 md:text-4xl">
            NOW SHOWING
          </h2>
        </header>

        {/* The unit: black bezel around a lit panel */}
        <div className="rounded-lg bg-[#05060a] p-2.5 shadow-[0_30px_80px_rgba(0,0,0,0.7)] md:p-3">
          <div className="grid overflow-hidden rounded-sm bg-[#0f1620] md:grid-cols-[15rem_1fr]">
            {/* Left screen: route info, as on the real thing */}
            <div className="hidden flex-col justify-between border-r border-white/8 bg-[#0b111a] p-5 md:flex">
              <div>
                <p className="font-mono text-[9px] tracking-[0.24em] text-white/30">次は NEXT</p>
                <p
                  className="mt-1.5 font-mono text-[15px] font-bold tracking-wide"
                  style={{ color: accent }}
                >
                  PROJECTS
                </p>
              </div>

              <div className="space-y-2.5">
                {section.entries.map((e, i) => (
                  <button
                    key={i}
                    onClick={() => go(i)}
                    className="flex w-full items-center gap-2.5 text-left"
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full transition"
                      style={{
                        backgroundColor: i === index ? accent : 'rgba(255,255,255,0.2)',
                      }}
                    />
                    <span
                      className="truncate font-mono text-[10.5px] tracking-wide transition"
                      style={{ color: i === index ? '#fff' : 'rgba(255,255,255,0.4)' }}
                    >
                      {String(i + 1).padStart(2, '0')} · {e.title.split('—')[0].trim()}
                    </span>
                  </button>
                ))}
              </div>

              <p className="font-mono text-[9px] tracking-[0.2em] text-white/20">
                {auto ? 'AUTO · CYCLING' : 'MANUAL'}
              </p>
            </div>

            {/* Right screen: the advert */}
            <div key={index} className="stop-arrive relative min-h-[18rem] p-5 md:min-h-[22rem] md:p-9">
              <div
                aria-hidden
                className="absolute inset-y-0 left-0 w-[3px]"
                style={{ backgroundColor: accent }}
              />

              <p className="font-mono text-[10px] tracking-[0.26em] text-white/35">
                {String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
              </p>

              <h3 className="mt-3 max-w-2xl text-2xl font-black leading-tight text-white md:text-[34px]">
                {entry.title}
              </h3>

              {entry.meta && (
                <p
                  className="mt-2.5 font-mono text-[12px] tracking-wider"
                  style={{ color: accent }}
                >
                  {entry.meta}
                </p>
              )}

              {entry.body && (
                <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-white/65">
                  {entry.body}
                </p>
              )}

              {entry.tags && (
                <div className="mt-6 flex flex-wrap gap-2">
                  {entry.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-sm border border-white/12 px-2.5 py-1 font-mono text-[10.5px] tracking-wider text-white/50"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}

              {entry.href && (
                <a
                  href={entry.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="mt-7 inline-block rounded-full border px-4 py-2 font-mono text-[10.5px] tracking-[0.18em] transition hover:bg-white/10"
                  style={{ borderColor: `${accent}66`, color: accent }}
                >
                  VIEW THE CODE ↗
                </a>
              )}

              {/* Mobile-only jump dots. The project list lives in the left
                  screen, which is hidden below md — without these there is no
                  way to reach a specific project on a phone. */}
              <div className="mt-7 flex gap-2 md:hidden">
                {section.entries.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => go(i)}
                    aria-label={`Project ${i + 1}`}
                    className="h-2.5 flex-1 rounded-full transition"
                    style={{
                      backgroundColor: i === index ? accent : 'rgba(255,255,255,0.18)',
                    }}
                  />
                ))}
              </div>

              {/* Manual paging */}
              <div className="mt-5 flex items-center gap-3 md:absolute md:bottom-9 md:right-9 md:mt-0">
                <button
                  onClick={() => go(index - 1)}
                  aria-label="Previous project"
                  className="grid h-9 w-9 place-items-center rounded-full border border-white/15 text-white/50 transition hover:border-white/45 hover:text-white"
                >
                  ‹
                </button>
                <button
                  onClick={() => go(index + 1)}
                  aria-label="Next project"
                  className="grid h-9 w-9 place-items-center rounded-full border border-white/15 text-white/50 transition hover:border-white/45 hover:text-white"
                >
                  ›
                </button>
              </div>
            </div>
          </div>

          {/* Scrolling ticker under the panel */}
          <div className="mt-2.5 overflow-hidden rounded-sm bg-[#0b111a] px-4 py-2">
            <p className="truncate font-mono text-[10px] tracking-[0.22em] text-white/25">
              ご乗車ありがとうございます · THANK YOU FOR RIDING · {section.blurb}
            </p>
          </div>
        </div>
      </div>

      <p className="mx-auto mt-10 w-full max-w-5xl font-mono text-[10px] tracking-[0.26em] text-white/25">
        ESC — BACK TO THE CARRIAGE
      </p>
    </div>
  )
}
