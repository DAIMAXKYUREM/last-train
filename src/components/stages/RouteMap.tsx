'use client'

import { CAREER_LINE, type Section } from '@/lib/content'

/**
 * Experience as a transit line diagram.
 *
 * The station-list displays above a train's doors are exactly this shape — a
 * rail, a dot per stop, the current one ringed — so the section borrows a form
 * the rest of the site already speaks.
 *
 * Horizontal on desktop, vertical on phones. A vertical-everywhere version was
 * simpler to maintain but left two-thirds of a widescreen viewport empty and
 * pushed the last stop below the fold, which is the opposite of what a line
 * diagram is for: you should be able to see the whole line at once.
 *
 * No SVG. The rail is a div, the dots are divs.
 */

/** Dot centres sit at the middle of each equal column, so the rail spans
 *  between the first and last rather than running off both edges. */
const RAIL_INSET = `${100 / (CAREER_LINE.length * 2)}%`

export function RouteMap({ section, onClose }: { section: Section; onClose: () => void }) {
  const accent = section.accent

  return (
    <div className="relative grid min-h-full w-full content-center overflow-y-auto bg-[#f4f1e8] text-[#1b1f26]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.55]"
        style={{
          backgroundImage:
            'radial-gradient(#c9c2b0 0.5px, transparent 0.5px), radial-gradient(#d6cfbd 0.5px, transparent 0.5px)',
          backgroundSize: '14px 14px, 9px 9px',
          backgroundPosition: '0 0, 4px 6px',
        }}
      />

      <button
        onClick={onClose}
        className="absolute right-6 top-6 z-20 font-mono text-[11px] tracking-[0.2em] text-[#6a7280] transition hover:text-[#1b1f26] md:right-10 md:top-9"
      >
        CLOSE ✕
      </button>

      <div className="relative mx-auto w-full max-w-6xl px-7 py-12 md:px-12">
        <header className="md:flex md:items-end md:justify-between md:gap-8">
          <div>
            <p className="font-mono text-[11px] tracking-[0.34em] text-[#8a8574]">路線図</p>
            <h2 className="mt-1.5 text-4xl font-black tracking-tight md:text-5xl">CAREER LINE</h2>
            <div className="mt-3 h-[5px] w-36 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <p className="mt-4 max-w-xs text-[14.5px] leading-relaxed text-[#555c66] md:mt-0 md:text-right">
            {CAREER_LINE.length} stops so far, oldest first. The line is still running.
          </p>
        </header>

        <ol className="relative mt-14 flex flex-col gap-10 pl-14 md:mt-20 md:flex-row md:gap-4 md:pl-0">
          {/* Rail — vertical on phones, horizontal from md up */}
          <div
            aria-hidden
            className="absolute bottom-8 left-[15px] top-2 w-[6px] rounded-full md:hidden"
            style={{ backgroundColor: accent }}
          />
          <div
            aria-hidden
            className="absolute top-[15px] hidden h-[6px] rounded-full md:block"
            style={{ backgroundColor: accent, left: RAIL_INSET, right: RAIL_INSET }}
          />

          {CAREER_LINE.map((stop) => (
            <li key={stop.code} className="relative md:flex-1 md:px-3 md:pt-16 md:text-center">
              {/* Station dot, centred on the rail in both orientations */}
              <span
                aria-hidden
                className="absolute -left-14 top-0 h-9 w-9 rounded-full border-[6px] bg-[#f4f1e8] md:left-1/2 md:-translate-x-1/2"
                style={{ borderColor: accent }}
              />
              {stop.current && (
                <span
                  aria-hidden
                  className="absolute -left-[62px] top-[-8px] h-[52px] w-[52px] animate-ping rounded-full opacity-25 md:left-1/2 md:-translate-x-1/2"
                  style={{ backgroundColor: accent }}
                />
              )}
              {/* Stem from rail to card, desktop only */}
              <span
                aria-hidden
                className="absolute left-1/2 top-9 hidden h-6 w-[2px] -translate-x-1/2 md:block"
                style={{ backgroundColor: accent, opacity: 0.45 }}
              />

              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 md:justify-center">
                <span
                  className="rounded-md px-2 py-0.5 font-mono text-[11px] font-bold tracking-widest text-[#f4f1e8]"
                  style={{ backgroundColor: accent }}
                >
                  {stop.code}
                </span>
                <h3 className="text-2xl font-black tracking-tight">{stop.name}</h3>
                <span className="font-mono text-[11px] tracking-widest text-[#8a8574]">
                  {stop.nameJa}
                </span>
              </div>

              <p className="mt-2 text-[14.5px] font-semibold text-[#3b424d]">{stop.role}</p>
              <p className="mt-0.5 font-mono text-[12px] tracking-wider text-[#8a8574]">
                {stop.dates}
              </p>
              <p className="mt-3 text-[14px] leading-relaxed text-[#555c66]">{stop.note}</p>

              {/* First person on purpose. "You are here" is what a station map
                  says to the person standing in front of it — on a career line
                  the reader is not at this stop, the owner is. */}
              {stop.current && (
                <p className="mt-3 font-[family-name:var(--font-hand)] text-[20px] leading-tight text-[#c8433a]">
                  where I am now
                </p>
              )}
            </li>
          ))}
        </ol>

        <p className="mt-14 font-mono text-[10px] tracking-[0.26em] text-[#a09a88] md:mt-20 md:text-center">
          ESC — BACK TO THE CARRIAGE
        </p>
      </div>
    </div>
  )
}
