'use client'

import type { Section } from '@/lib/content'

/**
 * Awards as a station stamp rally.
 *
 * Japanese stations put out a rubber stamp and a booklet; you collect one per
 * station. It is the right form for a list of things won, and it is native to
 * the carriage rather than borrowed from elsewhere.
 *
 * The ink look is `mix-blend-mode: multiply` plus a fixed rotation — a stamp
 * pressed by hand never lands square, and that imperfection is what stops these
 * reading as badge icons.
 *
 * One row on wide screens. A three-column grid wrapped the collection onto a
 * second row and pushed it under the fold, which defeats the object: a rally
 * book page is something you take in at a glance.
 */

const INKS = ['#c8433a', '#2f6f8f', '#6b5b95', '#3f7d52', '#a8622c']
/** Fixed, not random — the page should look identical on every visit. */
const TILT = [-6.5, 4.2, -2.8, 7.1, -4.4, 3.3]

export function StampRally({ section, onClose }: { section: Section; onClose: () => void }) {
  const empties = Math.max(0, 6 - section.entries.length)

  return (
    <div className="relative grid min-h-full w-full content-center overflow-y-auto bg-[#efe7d4] text-[#2a2419]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            'radial-gradient(#cfc4a8 0.6px, transparent 0.6px), radial-gradient(#dbd1b6 0.5px, transparent 0.5px)',
          backgroundSize: '12px 12px, 7px 7px',
          backgroundPosition: '0 0, 3px 5px',
        }}
      />

      <button
        onClick={onClose}
        className="absolute right-6 top-6 z-20 font-mono text-[11px] tracking-[0.2em] text-[#8a8065] transition hover:text-[#2a2419] md:right-10 md:top-9"
      >
        CLOSE ✕
      </button>

      <div className="relative mx-auto w-full max-w-6xl px-6 py-12 md:px-12">
        <header className="md:flex md:items-end md:justify-between md:gap-8">
          <div>
            <p className="font-mono text-[11px] tracking-[0.34em] text-[#9a8f72]">スタンプラリー</p>
            <h2 className="mt-1.5 text-4xl font-black tracking-tight md:text-5xl">STAMP RALLY</h2>
          </div>
          <p className="mt-3 font-[family-name:var(--font-hand)] text-[21px] text-[#c8433a] md:mt-0">
            {section.entries.length} collected, still going
          </p>
        </header>

        <div className="mt-12 grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 md:mt-16 lg:grid-cols-6">
          {section.entries.map((entry, i) => {
            const ink = INKS[i % INKS.length]

            const stamp = (
              <>
                <div
                  className="mx-auto grid h-[118px] w-[118px] place-items-center rounded-full border-[4px] text-center"
                  style={{
                    borderColor: ink,
                    color: ink,
                    transform: `rotate(${TILT[i % TILT.length]}deg)`,
                    mixBlendMode: 'multiply',
                    opacity: 0.86,
                    boxShadow: `inset 0 0 0 8px transparent, inset 0 0 0 9px ${ink}`,
                  }}
                >
                  <span className="px-2">
                    <span className="block font-mono text-[8px] tracking-[0.26em] opacity-70">
                      記念
                    </span>
                    <span className="mt-0.5 block text-[21px] font-black leading-none tracking-tight">
                      {entry.stamp ?? '✓'}
                    </span>
                    <span className="mt-1 block font-mono text-[7px] tracking-[0.2em] opacity-70">
                      STAMPED
                    </span>
                  </span>
                </div>

                <h3 className="mt-4 text-center text-[13px] font-bold leading-snug">
                  {entry.title}
                </h3>
                {entry.meta && (
                  <p className="mt-1 text-center font-[family-name:var(--font-hand)] text-[15px] leading-snug text-[#7a7057]">
                    {entry.meta}
                  </p>
                )}
              </>
            )

            return (
              <div key={i}>
                {entry.href ? (
                  <a
                    href={entry.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="block transition hover:-translate-y-1"
                  >
                    {stamp}
                  </a>
                ) : (
                  stamp
                )}
              </div>
            )
          })}

          {/* Slots left to fill. A rally book with no empty pages is finished,
              and this one is not. */}
          {Array.from({ length: empties }).map((_, i) => (
            <div key={`empty-${i}`} className="opacity-45">
              <div className="mx-auto grid h-[118px] w-[118px] place-items-center rounded-full border-[3px] border-dashed border-[#b3a888]">
                <span className="font-mono text-[9px] tracking-[0.22em] text-[#b3a888]">未取得</span>
              </div>
              <p className="mt-4 text-center font-[family-name:var(--font-hand)] text-[15px] text-[#b3a888]">
                not yet
              </p>
            </div>
          ))}
        </div>

        <p className="mt-12 font-mono text-[10px] tracking-[0.26em] text-[#a89d80] md:mt-16">
          ESC — BACK TO THE CARRIAGE
        </p>
      </div>
    </div>
  )
}
