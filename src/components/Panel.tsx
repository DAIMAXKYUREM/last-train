'use client'

import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { ALL_SECTIONS, type Entry, type Section } from '@/lib/content'

/** Wraps an entry in a link when it has one, and staggers it in either way. */
function Row({
  entry,
  index,
  className,
  style,
  children,
}: {
  entry: Entry
  index: number
  className: string
  style?: CSSProperties
  children: ReactNode
}) {
  return (
    <li
      className={`stop-arrive ${className}`}
      style={{ animationDelay: `${250 + index * 75}ms`, ...style }}
    >
      {entry.href ? (
        <a
          href={entry.href}
          target={entry.href.startsWith('http') ? '_blank' : undefined}
          rel="noreferrer noopener"
          className="block transition hover:opacity-80"
        >
          {children}
        </a>
      ) : (
        children
      )}
    </li>
  )
}

function LinkArrow({ entry }: { entry: Entry }) {
  if (!entry.href) return null
  return <span className="shrink-0 font-mono text-[10px] tracking-widest text-white/30">↗</span>
}

/**
 * Entry layout, chosen per section.
 *
 * Skills are a vocabulary, awards are a ranking, papers are citations — each
 * wants a different shape, and rendering all three as the same bulleted list
 * is the sort of thing that makes a portfolio read as a form someone filled in.
 */
function Entries({ section }: { section: Section }) {
  const { accent, panel, entries } = section

  if (panel === 'chips') {
    return (
      <ul className="mt-9 space-y-7">
        {entries.map((entry, i) => (
          <Row key={i} entry={entry} index={i} className="">
            <p className="font-mono text-[11px] tracking-[0.2em]" style={{ color: accent }}>
              {entry.title.toUpperCase()}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(entry.body ?? '')
                .split(/[,.]\s*/)
                .map((t) => t.trim())
                .filter(Boolean)
                .map((t) => (
                  <span
                    key={t}
                    className="rounded-md border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[12.5px] text-white/75"
                  >
                    {t}
                  </span>
                ))}
            </div>
          </Row>
        ))}
      </ul>
    )
  }

  if (panel === 'ranked') {
    return (
      <ol className="mt-9 space-y-5">
        {entries.map((entry, i) => (
          <Row
            key={i}
            entry={entry}
            index={i}
            className="flex gap-4 rounded-lg border border-white/8 bg-white/[0.03] p-4"
          >
            <span
              className="shrink-0 font-mono text-[26px] font-bold leading-none tabular-nums"
              style={{ color: accent, opacity: 1 - i * 0.16 }}
            >
              {String(i + 1).padStart(2, '0')}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <h3 className="text-[15.5px] font-bold text-white/95">{entry.title}</h3>
                <LinkArrow entry={entry} />
              </span>
              {entry.meta && (
                <p className="mt-1 font-mono text-[11px] leading-relaxed tracking-wider text-white/40">
                  {entry.meta}
                </p>
              )}
            </span>
          </Row>
        ))}
      </ol>
    )
  }

  if (panel === 'cite') {
    return (
      <ol className="mt-9 space-y-8">
        {entries.map((entry, i) => (
          <Row key={i} entry={entry} index={i} className="relative pl-9">
            <span
              className="absolute left-0 top-0.5 font-mono text-[11px] tabular-nums"
              style={{ color: accent }}
            >
              [{i + 1}]
            </span>
            <h3 className="font-serif text-[17px] leading-snug text-white/95">
              {entry.title} <LinkArrow entry={entry} />
            </h3>
            {entry.meta && (
              <p className="mt-2 text-[13px] italic leading-relaxed text-white/55">{entry.meta}</p>
            )}
            {entry.body && (
              <p className="mt-1 font-mono text-[11px] tracking-wide text-white/35">{entry.body}</p>
            )}
          </Row>
        ))}
      </ol>
    )
  }

  return (
    <ul className="mt-9 space-y-7">
      {entries.map((entry, i) => (
        <Row
          key={i}
          entry={entry}
          index={i}
          className="border-l-2 pl-5"
          style={{ borderColor: `${accent}44` }}
        >
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="text-[17px] font-bold text-white/95">{entry.title}</h3>
            <LinkArrow entry={entry} />
          </div>
          {entry.meta && (
            <p className="mt-1 font-mono text-[11px] tracking-wider text-white/40">{entry.meta}</p>
          )}
          {entry.body && (
            <p className="mt-2 text-[14.5px] leading-relaxed text-white/65">{entry.body}</p>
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
        </Row>
      ))}
    </ul>
  )
}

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

            <Entries section={section} />
          </div>
        )}
      </div>
    </aside>
  )
}
