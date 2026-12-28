'use client'

import type { ReactNode } from 'react'
import { Button, Close, useDialog } from '../ui'

/** The frame around every mini game: what it is, how you did, what it was really about. */
export function GameShell({ title, onClose, right, children }: { title: string; onClose: () => void; right?: ReactNode; children: ReactNode }) {
  const ref = useDialog<HTMLDivElement>(onClose)
  return (
    <div ref={ref} tabIndex={-1} role="dialog" aria-label={title} className="sheet-in pointer-events-auto fixed inset-0 z-40 flex flex-col overflow-y-auto bg-[#0b0e15] font-city text-[#eef1f6] outline-none">
      <header className="flex items-center gap-4 px-4 py-3 md:px-8">
        <h2 className="text-[20px] font-semibold [font-stretch:88%] md:text-[24px]">{title}</h2>
        <div className="ml-auto text-[16px] tabular-nums text-[#dde2ea]">{right}</div>
        <Close onClick={onClose} label="Leave the game" />
      </header>
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 pb-8 md:px-8">{children}</div>
    </div>
  )
}

export function Brief({ lead, how, onStart, children }: { lead: string; how: string; onStart: () => void; children?: ReactNode }) {
  return (
    <div className="my-auto max-w-2xl py-6">
      <p className="text-[24px] font-medium leading-snug md:text-[32px]">{lead}</p>
      <p className="mt-4 text-[17px] leading-relaxed text-[#b4bcc9]">{how}</p>
      {children}
      <Button kind="go" className="mt-7 min-w-36" onClick={onStart} autoFocus>
        Start
      </Button>
    </div>
  )
}

export function Result({ score, best, line, finding, onAgain, onPlace, placeLabel }: { score: string; best?: string; line: string; finding: string; onAgain: () => void; onPlace: () => void; placeLabel: string }) {
  return (
    <div className="my-auto max-w-2xl py-6">
      <p className="text-[64px] font-semibold leading-none [font-stretch:85%] md:text-[88px]">{score}</p>
      {best && <p className="mt-2 text-[15px] text-[#98a1b0]">{best}</p>}
      <p className="mt-5 text-[21px] font-medium leading-snug">{line}</p>
      <p className="mt-4 text-[17px] leading-relaxed text-[#b4bcc9]">{finding}</p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Button kind="go" onClick={onAgain}>
          Play again
        </Button>
        <Button onClick={onPlace}>{placeLabel}</Button>
      </div>
    </div>
  )
}

export function shuffle<T>(list: readonly T[]): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Keeps the best score on this device; returns it. */
export function keepBest(key: string, score: number) {
  const k = `city-best-${key}`
  const best = Math.max(score, Number(localStorage.getItem(k)) || 0)
  localStorage.setItem(k, String(best))
  return best
}
