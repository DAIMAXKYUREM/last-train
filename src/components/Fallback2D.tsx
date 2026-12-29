'use client'

import { ALL_SECTIONS, OWNER } from '@/lib/content'

/**
 * The no-WebGL / reduced-motion / phone version.
 *
 * Reads from the same `content.ts` as the 3D scene, so the two can never drift
 * apart. Designed as its own thing rather than as a broken 3D page — the
 * window band and the amber destination board carry the concept across without
 * asking the device for a single polygon.
 */
export function Fallback2D() {
  return (
    <main className="min-h-dvh bg-[#0d121c] text-white">
      {/* Window band: a CSS stand-in for the view out of the carriage. */}
      <div className="relative h-52 overflow-hidden border-b border-white/10 md:h-64">
        <div className="absolute inset-0 bg-gradient-to-b from-[#080c17] via-[#131a2b] to-[#2a3350]" />
        <div
          className="absolute inset-x-0 bottom-0 h-24 opacity-70"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, #0c1222 0 18px, transparent 18px 26px, #141c33 26px 58px, transparent 58px 64px, #0c1222 64px 96px, transparent 96px 108px)',
          }}
        />
        <div
          className="absolute inset-x-0 bottom-6 h-16 opacity-60"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, transparent 0 6px, rgba(255,204,102,0.55) 6px 9px, transparent 9px 21px, rgba(159,212,255,0.4) 21px 24px, transparent 24px 44px)',
          }}
        />
        <div className="absolute right-8 top-8 h-12 w-12 rounded-full bg-[#f4f1e4] opacity-90 shadow-[0_0_40px_rgba(244,241,228,0.35)]" />

        {/* Destination board */}
        <div className="absolute bottom-4 left-6 rounded-sm bg-black/75 px-3 py-1.5 backdrop-blur">
          <p className="font-mono text-[11px] tracking-[0.2em] text-amber-400">終電 LAST TRAIN</p>
        </div>
      </div>

      <div className="mx-auto max-w-2xl px-6 py-14 md:py-20">
        <header>
          <p className="font-mono text-[10px] tracking-[0.34em] text-white/40">23:47</p>
          <h1 className="mt-3 text-4xl font-black leading-none tracking-tight md:text-5xl">
            {OWNER.name}
          </h1>
          <p className="mt-3 text-white/60">{OWNER.role}</p>
          <p className="mt-1 max-w-prose text-[15px] leading-relaxed text-white/45">
            {OWNER.tagline}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="rounded-full bg-[#ffb35c] px-4 py-2 font-mono text-[11px] font-bold tracking-[0.12em] text-[#1a1206]"
            >
              ← STEP OFF
            </a>
            <a
              href={`mailto:${OWNER.email}`}
              className="rounded-full border border-white/25 px-4 py-2 font-mono text-[10px] tracking-[0.2em] transition hover:border-white/60"
            >
              SAY HELLO ↗
            </a>
            {OWNER.resumeUrl && (
              <a
                href={OWNER.resumeUrl}
                className="font-mono text-[10px] tracking-[0.2em] text-white/50 transition hover:text-white"
              >
                RESUME ↓
              </a>
            )}
          </div>
        </header>

        <div className="mt-16 space-y-16">
          {ALL_SECTIONS.map((section, i) => (
            <section key={section.id} id={section.id}>
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-[11px] tracking-[0.24em] text-white/25">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <p
                  className="font-mono text-[11px] tracking-[0.3em]"
                  style={{ color: section.accent }}
                >
                  {section.label.toUpperCase()}
                </p>
                {section.labelJa && (
                  <span className="font-mono text-[11px] text-white/25">{section.labelJa}</span>
                )}
              </div>

              <h2 className="mt-3 text-2xl font-black tracking-tight">{section.heading}</h2>
              {section.blurb && (
                <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-white/50">
                  {section.blurb}
                </p>
              )}

              <ul className="mt-7 space-y-6">
                {section.entries.map((entry, j) => {
                  const inner = (
                    <>
                      <h3 className="text-[17px] font-bold text-white/95">{entry.title}</h3>
                      {entry.meta && (
                        <p className="mt-1 font-mono text-[11px] tracking-wider text-white/40">
                          {entry.meta}
                        </p>
                      )}
                      {entry.body && (
                        <p className="mt-2 text-[14.5px] leading-relaxed text-white/65">
                          {entry.body}
                        </p>
                      )}
                    </>
                  )
                  return (
                    <li
                      key={j}
                      className="border-l-2 pl-5"
                      style={{ borderColor: `${section.accent}44` }}
                    >
                      {entry.href ? (
                        <a
                          href={entry.href}
                          target={entry.href.startsWith('http') ? '_blank' : undefined}
                          rel="noreferrer noopener"
                          className="block transition hover:opacity-80"
                        >
                          {inner}
                        </a>
                      ) : (
                        inner
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>

        <footer className="mt-20 border-t border-white/10 pt-6">
          <p className="font-mono text-[10px] leading-relaxed tracking-[0.16em] text-white/30">
            SIMPLIFIED VIEW — the full carriage needs WebGL and motion enabled.
          </p>
        </footer>
      </div>
    </main>
  )
}
