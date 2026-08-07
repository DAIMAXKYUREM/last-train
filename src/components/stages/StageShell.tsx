'use client'

import type { CSSProperties, ReactNode } from 'react'

/**
 * Shared chrome for the full-screen section stages.
 *
 * Exists because the same mistake was made in all seven of them: the headers
 * were sized for desktop and only ever scaled *up* with `md:`, leaving the
 * mobile base at `text-4xl`. On a phone that ate close to half the viewport
 * before any content appeared, so every stage looked like it had been cut off.
 *
 * Sizing the base for the small screen and scaling up from there fixes the
 * whole class of it, and stops the next stage reintroducing it.
 */

export function StageShell({
  className,
  grain,
  onClose,
  closeClass = 'text-white/40 hover:text-white',
  children,
}: {
  /** Background and text colours for this stage. */
  className: string
  /** Optional texture overlay, rendered behind the content. */
  grain?: CSSProperties
  onClose: () => void
  closeClass?: string
  children: ReactNode
}) {
  return (
    // `h-full` not `min-h-full`: only a bounded height makes this an actual
    // scroll container. With min-height the element simply grows to fit its
    // content, and Stage's `overflow-hidden` then clips whatever spills.
    //
    // `justify-start` on small screens, safe-centred above. Centred content
    // that overflows its container gets clipped at the *top* with no way to
    // scroll back to it — which is what was cutting the stages off on a phone.
    // `safe center` degrades to start when it would overflow, so desktop still
    // centres without inheriting the bug.
    <div
      className={`relative flex h-full w-full flex-col justify-start overflow-y-auto md:[justify-content:safe_center] ${className}`}
    >
      {grain && <div aria-hidden className="pointer-events-none absolute inset-0" style={grain} />}

      <button
        onClick={onClose}
        className={`absolute right-5 top-5 z-20 font-mono text-[11px] tracking-[0.2em] transition md:right-10 md:top-9 ${closeClass}`}
      >
        CLOSE ✕
      </button>

      <div className="relative mx-auto w-full max-w-6xl px-6 py-10 md:px-12 md:py-14">
        {children}
      </div>
    </div>
  )
}

export function StageHeader({
  kana,
  title,
  accent,
  aside,
  kanaClass = 'text-white/35',
  align = 'left',
}: {
  kana: string
  title: string
  /** Draws the rule under the title when set. */
  accent?: string
  aside?: ReactNode
  kanaClass?: string
  align?: 'left' | 'center'
}) {
  const centred = align === 'center'

  return (
    <header
      className={
        centred ? 'text-center' : 'md:flex md:items-end md:justify-between md:gap-8'
      }
    >
      <div>
        <p
          className={`font-mono text-[10px] tracking-[0.3em] md:text-[11px] md:tracking-[0.34em] ${kanaClass}`}
        >
          {kana}
        </p>
        <h2 className="mt-1 text-[27px] font-black leading-[1.05] tracking-tight md:mt-1.5 md:text-5xl">
          {title}
        </h2>
        {accent && (
          <div
            className={`mt-2.5 h-[4px] w-24 rounded-full md:mt-3 md:h-[5px] md:w-36 ${centred ? 'mx-auto' : ''}`}
            style={{ backgroundColor: accent }}
          />
        )}
      </div>
      {aside && <div className="mt-3 md:mt-0 md:text-right">{aside}</div>}
    </header>
  )
}
