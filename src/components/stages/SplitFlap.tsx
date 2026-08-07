'use client'

import type { Section } from '@/lib/content'

/**
 * Skills as a mechanical departure board.
 *
 * Tiles flip down into place in sequence, the way a split-flap display settles
 * row by row. Per-tile rather than per-character: a real per-character board
 * for this much text is several hundred animated elements for an effect the eye
 * reads identically, and it would cost more than it returns on a phone.
 *
 * The clatter comes from the stagger, not the granularity.
 */
export function SplitFlap({ section, onClose }: { section: Section; onClose: () => void }) {
  const rows = section.entries.map((entry) => ({
    title: entry.title,
    tokens: (entry.body ?? '')
      .split(/[,.]\s*/)
      .map((t) => t.trim())
      .filter(Boolean),
  }))

  // Running tile count per row, so the stagger continues across rows instead of
  // restarting. Derived rather than accumulated in a mutable counter — n is
  // tiny, and a reassigned local during render is exactly what the React
  // compiler will not allow.
  const startIndex = rows.map((_, i) =>
    rows.slice(0, i).reduce((n, r) => n + r.tokens.length, 0),
  )

  return (
    <div className="relative min-h-full w-full overflow-y-auto bg-[#0b0b0d] text-[#f2b544]">
      <button
        onClick={onClose}
        className="absolute right-6 top-6 z-20 font-mono text-[11px] tracking-[0.2em] text-white/40 transition hover:text-white md:right-10 md:top-9"
      >
        CLOSE ✕
      </button>

      <div className="relative mx-auto max-w-5xl px-6 py-10 md:px-10 md:py-16">
        <header className="border-b border-[#f2b544]/25 pb-4 md:pb-5">
          <p className="font-mono text-[10px] tracking-[0.3em] text-[#f2b544]/55 md:text-[11px] md:tracking-[0.34em]">
            技術案内板
          </p>
          <h2 className="mt-1.5 font-mono text-[25px] font-bold leading-[1.05] tracking-tight md:mt-2 md:text-4xl">
            SKILLS BOARD
          </h2>
        </header>

        {/* Column header, as on a departures board */}
        {/* Column headers only make sense once there are columns — on a phone
            the rows stack, so the labels would be describing nothing. */}
        <div className="mt-8 hidden grid-cols-[13rem_1fr] gap-4 border-b border-[#f2b544]/15 pb-2 font-mono text-[10px] tracking-[0.24em] text-[#f2b544]/45 md:grid">
          <span>CATEGORY</span>
          <span>STACK</span>
        </div>

        <div className="mt-5 space-y-5 md:mt-6 md:space-y-7">
          {rows.map((r, row) => (
            <div
              key={r.title}
              className="grid grid-cols-1 items-start gap-2 md:grid-cols-[13rem_1fr] md:gap-4"
            >
              <p
                className="flap font-mono text-[12px] uppercase leading-snug tracking-[0.14em] text-[#f2b544]/80"
                style={{ animationDelay: `${row * 140}ms` }}
              >
                {r.title}
              </p>

              <div className="flex flex-wrap gap-1.5">
                {r.tokens.map((t, i) => (
                  <span
                    key={t}
                    className="flap rounded-[3px] border-b border-black/60 bg-[#17171b] px-2.5 py-1.5 font-mono text-[12.5px] tracking-wide text-[#f2d18a] shadow-[inset_0_-1px_0_rgba(255,255,255,0.06)]"
                    style={{ animationDelay: `${180 + (startIndex[row] + i) * 34}ms` }}
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>

        <p className="mt-20 font-mono text-[10px] tracking-[0.26em] text-[#f2b544]/35">
          ESC — BACK TO THE CARRIAGE
        </p>
      </div>
    </div>
  )
}
