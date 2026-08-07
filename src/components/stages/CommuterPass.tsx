'use client'

import { OWNER, type Section } from '@/lib/content'

/**
 * About as a 定期券 — a season ticket.
 *
 * A commuter pass is the one object on a train that is *about a person*: their
 * name, their line, the dates they are valid for. That makes it the obvious
 * form for this section, and it means "about me" arrives as an object you'd
 * find in a wallet rather than a paragraph under a heading.
 *
 * Card on the left, prose on the right, both centred in the viewport.
 */
export function CommuterPass({ section, onClose }: { section: Section; onClose: () => void }) {
  const accent = section.accent

  return (
    <div className="relative flex h-full w-full flex-col justify-start overflow-y-auto bg-[#12161d] text-[#e8ecf2] md:[justify-content:safe_center]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'repeating-linear-gradient(115deg, rgba(255,255,255,0.02) 0 1px, transparent 1px 12px)',
        }}
      />

      <button
        onClick={onClose}
        className="absolute right-6 top-6 z-20 font-mono text-[11px] tracking-[0.2em] text-white/40 transition hover:text-white md:right-10 md:top-9"
      >
        CLOSE ✕
      </button>

      <div className="relative mx-auto w-full max-w-6xl px-6 py-10 md:px-12 md:py-14">
        <header>
          <p className="font-mono text-[10px] tracking-[0.3em] text-white/35 md:text-[11px] md:tracking-[0.34em]">
            定期券
          </p>
          <h2 className="mt-1 text-[27px] font-black leading-[1.05] tracking-tight md:mt-1.5 md:text-5xl">
            COMMUTER PASS
          </h2>
        </header>

        <div className="mt-7 grid items-start gap-7 md:mt-14 md:grid-cols-[22rem_1fr] md:gap-14">
          {/* The pass itself */}
          <div
            className="overflow-hidden rounded-xl bg-[#f2efe6] text-[#1b1f26] shadow-[0_24px_60px_rgba(0,0,0,0.5)]"
            style={{ transform: 'rotate(-1.2deg)' }}
          >
            <div
              className="flex items-baseline justify-between px-4 py-2.5"
              style={{ backgroundColor: accent }}
            >
              <span className="font-mono text-[10px] font-bold tracking-[0.24em] text-black/65">
                定期券 · SEASON
              </span>
              <span className="font-mono text-[9px] tracking-[0.18em] text-black/45">IC</span>
            </div>

            <div className="flex gap-4 p-4">
              {/* Photo box — abstract rather than a photo, matching the poster */}
              <div
                className="grid h-[86px] w-[68px] shrink-0 place-items-end overflow-hidden rounded-sm"
                style={{ backgroundColor: `${accent}2e` }}
              >
                <svg viewBox="0 0 68 86" className="h-full w-full" aria-hidden>
                  <circle cx="34" cy="32" r="16" fill={accent} opacity="0.75" />
                  <ellipse cx="34" cy="82" rx="27" ry="26" fill={accent} opacity="0.75" />
                </svg>
              </div>

              <div className="min-w-0">
                <p className="font-mono text-[8.5px] tracking-[0.22em] text-[#8a8574]">氏名 NAME</p>
                <p className="truncate text-[19px] font-black leading-tight">{OWNER.name}</p>
                <p className="mt-2.5 font-mono text-[8.5px] tracking-[0.22em] text-[#8a8574]">
                  区間 SECTION
                </p>
                <p className="text-[12.5px] font-semibold leading-snug">
                  Bhubaneswar ⇄ anywhere interesting
                </p>
              </div>
            </div>

            <div className="flex items-end justify-between border-t border-dashed border-[#c9c2b0] px-4 py-3">
              <div>
                <p className="font-mono text-[8.5px] tracking-[0.22em] text-[#8a8574]">
                  有効期間 VALID
                </p>
                <p className="font-mono text-[12px] font-bold tracking-wide">2024.09 — 2028.06</p>
              </div>
              {/* IC chip */}
              <div className="grid h-7 w-9 grid-cols-3 gap-[2px] rounded-[3px] bg-[#c9a227] p-[3px]">
                {Array.from({ length: 6 }).map((_, i) => (
                  <span key={i} className="rounded-[1px] bg-black/25" />
                ))}
              </div>
            </div>

            <div className="px-4 pb-3">
              <p className="font-mono text-[8px] tracking-[0.2em] text-[#a89f88]">
                IIIT BHUBANESWAR · B.TECH INFORMATION TECHNOLOGY
              </p>
            </div>
          </div>

          {/* The prose */}
          <div className="space-y-8">
            {section.entries.map((entry, i) => (
              <div key={i}>
                <p
                  className="font-mono text-[11px] tracking-[0.22em]"
                  style={{ color: accent }}
                >
                  {entry.title.toUpperCase()}
                </p>
                {entry.meta && (
                  <p className="mt-1 font-mono text-[11px] tracking-wider text-white/40">
                    {entry.meta}
                  </p>
                )}
                {entry.body && (
                  <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-white/70">
                    {entry.body}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        <p className="mt-12 font-mono text-[10px] tracking-[0.26em] text-white/25 md:mt-16">
          ESC — BACK TO THE CARRIAGE
        </p>
      </div>
    </div>
  )
}
