'use client'

import { CAREER_LINE, type Section } from '@/lib/content'
import { StageHeader, StageShell } from './StageShell'

/**
 * Experience as a transit line diagram.
 *
 * The station-list displays above a train's doors are exactly this shape — a
 * rail, a dot per stop, the current one ringed — so the section borrows a form
 * the rest of the site already speaks.
 *
 * Horizontal on desktop, vertical on phones. A vertical-everywhere version was
 * simpler to maintain but left two-thirds of a widescreen viewport empty; a
 * horizontal-everywhere one is unreadable on a phone.
 *
 * No SVG. The rail is a div, the dots are divs.
 */

/** Dot centres sit at the middle of each equal column, so the rail spans
 *  between the first and last rather than running off both edges. */
const RAIL_INSET = `${100 / (CAREER_LINE.length * 2)}%`

export function RouteMap({ section, onClose }: { section: Section; onClose: () => void }) {
  const accent = section.accent

  return (
    <StageShell
      className="bg-[#f4f1e8] text-[#1b1f26]"
      closeClass="text-[#6a7280] hover:text-[#1b1f26]"
      onClose={onClose}
      grain={{
        opacity: 0.55,
        backgroundImage:
          'radial-gradient(#c9c2b0 0.5px, transparent 0.5px), radial-gradient(#d6cfbd 0.5px, transparent 0.5px)',
        backgroundSize: '14px 14px, 9px 9px',
        backgroundPosition: '0 0, 4px 6px',
      }}
    >
      <StageHeader
        kana="路線図"
        title="CAREER LINE"
        accent={accent}
        kanaClass="text-[#8a8574]"
        aside={
          <p className="max-w-xs text-[13px] leading-relaxed text-[#555c66] md:text-[14.5px]">
            {CAREER_LINE.length} stops so far, oldest first. The line is still running.
          </p>
        }
      />

      <ol className="relative mt-9 flex flex-col gap-7 pl-12 md:mt-20 md:flex-row md:gap-4 md:pl-0">
        {/* Rail — vertical on phones, horizontal from md up */}
        <div
          aria-hidden
          className="absolute bottom-7 left-[15px] top-2 w-[6px] rounded-full md:hidden"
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
              className="absolute -left-12 top-0 h-9 w-9 rounded-full border-[6px] bg-[#f4f1e8] md:left-1/2 md:-translate-x-1/2"
              style={{ borderColor: accent }}
            />
            {stop.current && (
              <span
                aria-hidden
                className="absolute -left-[54px] top-[-8px] h-[52px] w-[52px] animate-ping rounded-full opacity-25 md:left-1/2 md:-translate-x-1/2"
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
                className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-[#f4f1e8] md:rounded-md md:px-2 md:text-[11px]"
                style={{ backgroundColor: accent }}
              >
                {stop.code}
              </span>
              <h3 className="text-xl font-black tracking-tight md:text-2xl">{stop.name}</h3>
              <span className="font-mono text-[10px] tracking-widest text-[#8a8574] md:text-[11px]">
                {stop.nameJa}
              </span>
            </div>

            <p className="mt-1.5 text-[13.5px] font-semibold text-[#3b424d] md:mt-2 md:text-[14.5px]">
              {stop.role}
            </p>
            <p className="mt-0.5 font-mono text-[11px] tracking-wider text-[#8a8574] md:text-[12px]">
              {stop.dates}
            </p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[#555c66] md:mt-3 md:text-[14px]">
              {stop.note}
            </p>

            {/* First person on purpose. "You are here" is what a station map
                says to the person standing in front of it — on a career line
                the reader is not at this stop, the owner is. */}
            {stop.current && (
              <p className="mt-2.5 font-[family-name:var(--font-hand)] text-[18px] leading-tight text-[#c8433a] md:mt-3 md:text-[20px]">
                where I am now
              </p>
            )}
          </li>
        ))}
      </ol>

      <p className="mt-10 font-mono text-[10px] tracking-[0.26em] text-[#a09a88] md:mt-20 md:text-center">
        ESC — BACK TO THE CARRIAGE
      </p>
    </StageShell>
  )
}
