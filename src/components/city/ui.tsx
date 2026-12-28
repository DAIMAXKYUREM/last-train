'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/** Shared pieces of the city's interface. Dark sign plates, one typeface, amber for "go". */

export const PLATE = 'bg-[#0b0e15]/95 text-[#eef1f6] shadow-[0_18px_60px_rgba(0,0,0,0.5)] ring-1 ring-white/10'

export function Button({ children, onClick, href, kind = 'plain', className = '', ...rest }: { children: ReactNode; onClick?: () => void; href?: string; kind?: 'go' | 'plain' | 'bare' | 'hud'; className?: string; 'aria-label'?: string; 'aria-pressed'?: boolean; autoFocus?: boolean }) {
  const look = {
    go: 'bg-[#ffb35c] text-[#1a1206] font-semibold hover:bg-[#ffc682]',
    plain: 'bg-white/[0.07] text-[#eef1f6] font-medium ring-1 ring-white/12 hover:bg-white/[0.14]',
    hud: 'bg-[#0b0e15]/82 text-[#eef1f6] font-medium ring-1 ring-white/15 hover:bg-[#1c2331]',
    bare: 'text-[#c3cad6] font-medium hover:text-white',
  }[kind]
  const cls = `pointer-events-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-[15px] leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb35c] ${look} ${className}`
  if (href)
    return (
      <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className={cls} {...rest}>
        {children}
      </a>
    )
  return (
    <button type="button" onClick={onClick} className={cls} {...rest}>
      {children}
    </button>
  )
}

export function Key({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-[4px] border border-white/25 bg-white/[0.08] px-1.5 font-city text-[13px] font-semibold text-white">{children}</kbd>
}

export function Close({ onClick, label = 'Close' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="pointer-events-auto grid size-11 shrink-0 place-items-center rounded-md text-[#c3cad6] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#ffb35c]">
      <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <path d="M3 3l10 10M13 3L3 13" />
      </svg>
    </button>
  )
}

/** Moves focus in on open, keeps Tab inside, gives focus back on close. */
export function useDialog<T extends HTMLElement>(onClose: () => void) {
  const ref = useRef<T>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    const el = ref.current
    const before = document.activeElement as HTMLElement | null
    // Something inside may have asked for focus already (a Start button, say).
    if (el && !el.contains(before)) el.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close.current()
      }
      if (e.key !== 'Tab' || !el) return
      const f = [...el.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,[tabindex="0"]')].filter((x) => x.offsetParent)
      if (!f.length) return
      const first = f[0]
      const last = f[f.length - 1]
      if (!el.contains(document.activeElement)) {
        e.preventDefault()
        first.focus()
      } else if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      if (before && !el?.contains(before)) before.focus?.({ preventScroll: true })
    }
  }, [])
  return ref
}
