'use client'

import { useEffect } from 'react'
import { ALL_SECTIONS } from '@/lib/content'

/**
 * The reading panel.
 *
 * Plain HTML over the canvas, not 3D text — crisp type, real scrolling, real
 * links, and it stays accessible. Rendering a resume as geometry is a way to
 * make it both slower and harder to read.
 */
export function Panel({
  activeId,
  onClose,
}: {
  activeId: string | null
  onClose: () => void
}) {
  const section = ALL_SECTIONS.find((s) => s.id === activeId) ?? null

  useEffect(() => {
    if (!section) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [section, onClose])

  return (
    <aside
      aria-hidden={!section}
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 md:inset-y-0 md:left-auto md:right-0 md:w-[min(30rem,42vw)] ${
        section ? '' : 'select-none'
      }`}
    >
      <div
        className={`pointer-events-auto h-[68vh] overflow-y-auto border-t border-white/10 bg-[#0d121c]/92 backdrop-blur-xl transition-transform duration-500 ease-out md:h-full md:border-l md:border-t-0 ${
          section ? 'translate-y-0 md:translate-x-0' : 'translate-y-full md:translate-y-0 md:translate-x-full'
        }`}
      >
        {section && (
          // Keyed by section so the stagger replays on every arrival rather
          // than only the first — React would otherwise reuse these nodes.
          <div key={section.id} className="relative px-6 py-7 md:px-9 md:py-12">
            <div
              className="absolute inset-x-0 top-0 h-[3px]"
              style={{ backgroundColor: section.accent }}
            />

            <button
              onClick={onClose}
              aria-label="Close"
              className="absolute right-5 top-6 font-mono text-[11px] tracking-[0.2em] text-white/45 transition hover:text-white"
            >
              CLOSE ✕
            </button>

            <p
              className="stop-arrive font-mono text-[11px] tracking-[0.3em]"
              style={{ color: section.accent, animationDelay: '60ms' }}
            >
              {section.label.toUpperCase()}
              {section.labelJa && <span className="ml-3 text-white/35">{section.labelJa}</span>}
            </p>

            <h2
              className="stop-arrive mt-3 text-3xl font-black leading-tight text-white md:text-4xl"
              style={{ animationDelay: '130ms' }}
            >
              {section.heading}
            </h2>

            {section.blurb && (
              <p
                className="stop-arrive mt-3 max-w-prose text-[15px] leading-relaxed text-white/55"
                style={{ animationDelay: '190ms' }}
              >
                {section.blurb}
              </p>
            )}

            <ul className="mt-9 space-y-7">
              {section.entries.map((entry, i) => {
                const inner = (
                  <>
                    <div className="flex items-baseline justify-between gap-4">
                      <h3 className="text-[17px] font-bold text-white/95">{entry.title}</h3>
                      {entry.href && (
                        <span className="shrink-0 font-mono text-[10px] tracking-widest text-white/30">
                          ↗
                        </span>
                      )}
                    </div>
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
                    {entry.tags && entry.tags.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {entry.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-full border border-white/12 px-2.5 py-0.5 font-mono text-[10px] tracking-wider text-white/45"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                )

                return (
                  <li
                    key={i}
                    className="stop-arrive border-l-2 pl-5"
                    style={{
                      borderColor: `${section.accent}44`,
                      animationDelay: `${250 + i * 75}ms`,
                    }}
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
          </div>
        )}
      </div>
    </aside>
  )
}
