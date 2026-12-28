'use client'

import type { Section } from '@/lib/content'

/**
 * Papers filed as train tickets.
 *
 * A citation already has the shape of a ticket — origin, destination, date —
 * so authors become the origin, the venue the destination, and the publication
 * date the travel date. It scans faster than a citation block and it is still,
 * factually, the citation.
 *
 * Laid side by side rather than stacked. Two tickets in a column left most of a
 * widescreen viewport empty and pushed the second one under the fold; a wallet
 * you can see the whole of is the point.
 */
export function TicketWallet({ section, onClose }: { section: Section; onClose: () => void }) {
  return (
    <div className="relative flex h-full w-full flex-col justify-start overflow-y-auto bg-[#1a1712] text-[#efe7d4] md:[justify-content:safe_center]">
      {/* Desk surface */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'repeating-linear-gradient(94deg, rgba(255,255,255,0.018) 0 2px, transparent 2px 9px)',
        }}
      />

      <button
        onClick={onClose}
        className="absolute right-6 top-6 z-20 font-mono text-[11px] tracking-[0.2em] text-white/40 transition hover:text-white md:right-10 md:top-9"
      >
        CLOSE ✕
      </button>

      <div className="relative mx-auto w-full max-w-6xl px-6 py-10 md:px-12 md:py-14">
        <header className="md:flex md:items-end md:justify-between md:gap-8">
          <div>
            <p className="font-mono text-[10px] tracking-[0.3em] text-white/35 md:text-[11px] md:tracking-[0.34em]">
              きっぷ入れ
            </p>
            <h2 className="mt-1 text-[27px] font-black leading-[1.05] tracking-tight md:mt-1.5 md:text-5xl">
              TICKET WALLET
            </h2>
          </div>
          <p className="mt-2.5 font-[family-name:var(--font-hand)] text-[18px] text-[#e0a44a] md:mt-0 md:text-[21px]">
            {section.entries.length} journeys so far
          </p>
        </header>

        <div className="mt-8 grid gap-5 md:mt-16 md:grid-cols-2 md:gap-7">
          {section.entries.map((entry, i) => {
            // "Authors · Venue · Date" — split back out into ticket fields.
            const parts = (entry.meta ?? '').split('·').map((s) => s.trim())
            const [authors = '', venue = '', date = ''] = parts

            const ticket = (
              <article className="group relative flex h-full overflow-hidden rounded-lg bg-[#f4efe0] text-[#2a2419] shadow-[0_18px_40px_rgba(0,0,0,0.45)] transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_28px_60px_rgba(0,0,0,0.55)]">
                {/* Stub */}
                <div
                  className="relative flex w-12 shrink-0 items-center justify-center"
                  style={{ backgroundColor: section.accent }}
                >
                  <span
                    className="font-mono text-[10px] font-bold tracking-[0.28em] text-black/60"
                    style={{ writingMode: 'vertical-rl' }}
                  >
                    NO. {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="absolute bottom-4 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-[#1a1712]" />
                </div>

                {/* Perforation */}
                <div
                  aria-hidden
                  className="w-px shrink-0"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(180deg, #2a2419 0 5px, transparent 5px 11px)',
                    opacity: 0.32,
                  }}
                />

                <div className="flex min-w-0 flex-1 flex-col p-5">
                  <div className="grid grid-cols-1 gap-x-5 gap-y-3 font-mono text-[9.5px] tracking-[0.2em] text-[#8a8065] sm:grid-cols-[1fr_auto]">
                    <span>
                      FROM
                      <span className="mt-0.5 block text-[11px] leading-snug tracking-normal text-[#3b3527]">
                        {authors}
                      </span>
                    </span>
                    <span className="sm:text-right">
                      DATE
                      <span className="mt-0.5 block whitespace-nowrap text-[11px] tracking-normal text-[#3b3527]">
                        {date}
                      </span>
                    </span>
                    <span className="sm:col-span-2">
                      TO
                      <span className="mt-0.5 block text-[11px] tracking-normal text-[#3b3527]">
                        {venue}
                      </span>
                    </span>
                  </div>

                  <h3 className="mt-4 font-serif text-[17px] leading-snug">{entry.title}</h3>

                  {entry.body && (
                    <p className="mt-2 font-mono text-[10.5px] leading-relaxed tracking-wide text-[#8a8065]">
                      {entry.body}
                    </p>
                  )}

                  <div className="mt-auto pt-5">
                    {entry.href && (
                      <p className="mb-2.5 font-mono text-[10px] tracking-[0.2em] text-[#8a8065] transition group-hover:text-[#2a2419]">
                        READ THE PAPER ↗
                      </p>
                    )}
                    {/* Magnetic stripe */}
                    <div className="h-2.5 w-full rounded-[1px] bg-[#3b3527]/85" />
                  </div>
                </div>
              </article>
            )

            return entry.href ? (
              <a
                key={i}
                href={entry.href}
                target="_blank"
                rel="noreferrer noopener"
                className="block"
              >
                {ticket}
              </a>
            ) : (
              <div key={i}>{ticket}</div>
            )
          })}
        </div>

        <p className="mt-12 font-mono text-[10px] tracking-[0.26em] text-white/25 md:mt-16">
          ESC — BACK TO THE CARRIAGE
        </p>
      </div>
    </div>
  )
}
