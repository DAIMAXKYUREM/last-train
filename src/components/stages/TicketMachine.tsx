'use client'

import { OWNER, type Section } from '@/lib/content'

/**
 * Contact as a JR ticket machine.
 *
 * Buying a ticket to somewhere is a better frame for "get in touch" than a
 * mailto link, and the fare-button grid is a genuinely good navigation
 * pattern — big targets, obvious prices, no ambiguity about what each does.
 *
 * The one stage that stays translucent. Everything else replaces the carriage
 * outright; this one sits over it behind a blur, so you can still see you are
 * on the train while you buy the ticket.
 */

type Fare = {
  label: string
  ja: string
  value: string
  href: string
  fare: string
}

export function TicketMachine({ section, onClose }: { section: Section; onClose: () => void }) {
  const fares: Fare[] = [
    {
      label: 'EMAIL',
      ja: 'メール',
      value: OWNER.email,
      href: `mailto:${OWNER.email}`,
      fare: '¥ 0',
    },
    { label: 'GITHUB', ja: 'コード', value: 'DAIMAXKYUREM', href: OWNER.github, fare: '¥ 0' },
    { label: 'LINKEDIN', ja: '職歴', value: 'shreyas-changder', href: OWNER.linkedin, fare: '¥ 0' },
    { label: 'LEETCODE', ja: '演習', value: 'evildeity', href: OWNER.leetcode, fare: '¥ 0' },
    { label: 'RÉSUMÉ', ja: '履歴書', value: 'PDF · one page', href: OWNER.resumeUrl, fare: '¥ 0' },
  ].filter((f) => Boolean(f.href))

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-start overflow-y-auto bg-black/55 px-5 py-10 backdrop-blur-xl md:py-14 md:[justify-content:safe_center]">
      <button
        onClick={onClose}
        className="absolute right-6 top-6 z-20 font-mono text-[11px] tracking-[0.2em] text-white/45 transition hover:text-white md:right-10 md:top-9"
      >
        CLOSE ✕
      </button>

      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/12 bg-[#11151d]/90 shadow-[0_40px_120px_rgba(0,0,0,0.6)]">
        {/* Machine header */}
        <div
          className="flex items-baseline justify-between px-6 py-4"
          style={{ backgroundColor: section.accent }}
        >
          <div>
            <p className="font-mono text-[10px] tracking-[0.3em] text-black/55">きっぷ</p>
            <h2 className="text-xl font-black tracking-tight text-black/85">TICKETS</h2>
          </div>
          <p className="font-mono text-[10px] tracking-[0.2em] text-black/55">SELECT DESTINATION</p>
        </div>

        {/* Fare chart above the buttons, as on the real thing */}
        <div className="border-b border-white/8 px-6 py-4">
          <p className="font-mono text-[9px] tracking-[0.26em] text-white/35">運賃表 · FARE CHART</p>
          <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5">
            {fares.map((f) => (
              <span key={f.label} className="font-mono text-[10.5px] tracking-wider text-white/40">
                {f.label} <span className="text-white/25">·</span>{' '}
                <span style={{ color: section.accent }}>{f.fare}</span>
              </span>
            ))}
          </div>
          <p className="mt-3 font-[family-name:var(--font-hand)] text-[18px] text-white/45">
            every fare is free, I just like the format
          </p>
        </div>

        {/* Fare buttons */}
        <div className="grid grid-cols-1 gap-2.5 p-5 sm:grid-cols-2">
          {fares.map((f) => (
            <a
              key={f.label}
              href={f.href}
              target={f.href.startsWith('http') ? '_blank' : undefined}
              rel="noreferrer noopener"
              className="group flex items-center justify-between gap-3 rounded-lg border border-white/12 bg-white/[0.04] px-4 py-3.5 transition hover:bg-white/[0.09] active:translate-y-[1.5px] active:bg-white/[0.13]"
              style={{ boxShadow: 'inset 0 -2px 0 rgba(0,0,0,0.4)' }}
            >
              <span className="min-w-0">
                <span className="flex items-baseline gap-2">
                  <span
                    className="font-mono text-[12.5px] font-bold tracking-[0.14em]"
                    style={{ color: section.accent }}
                  >
                    {f.label}
                  </span>
                  <span className="font-mono text-[10px] text-white/30">{f.ja}</span>
                </span>
                <span className="mt-0.5 block truncate font-mono text-[11px] text-white/45">
                  {f.value}
                </span>
              </span>
              <span className="shrink-0 font-mono text-[11px] text-white/25 transition group-hover:text-white/60">
                ↗
              </span>
            </a>
          ))}
        </div>

        {/* Coin slot / change tray, purely for the silhouette */}
        <div className="flex items-center justify-between border-t border-white/8 px-6 py-4">
          <span className="h-1.5 w-16 rounded-full bg-white/12" />
          <p className="font-mono text-[10px] tracking-[0.22em] text-white/30">
            {section.blurb || 'OPEN TO INTERESTING PROBLEMS'}
          </p>
          <span className="h-6 w-20 rounded-sm bg-black/60 shadow-[inset_0_2px_6px_rgba(0,0,0,0.8)]" />
        </div>
      </div>

      <p className="mt-8 font-mono text-[10px] tracking-[0.26em] text-white/30">
        ESC — BACK TO THE CARRIAGE
      </p>
    </div>
  )
}
