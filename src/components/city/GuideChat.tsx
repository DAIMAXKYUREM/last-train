'use client'

import { useEffect, useRef, useState } from 'react'
import type { AgentChat } from '@/lib/useAgentChat'
import { Button, Close, PLATE } from './ui'

const STARTERS = ['What is fluent-but-wrong?', 'What happens at C1X?', 'Which paper should I read first?']

/** Talking to the drone. */
export function GuideChat({ chat }: { chat: AgentChat }) {
  const [draft, setDraft] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' })
  }, [chat.turns, chat.pending])
  useEffect(() => {
    input.current?.focus()
  }, [])
  return (
    <section
      aria-label="Ask the guide"
      onKeyDown={(e) => {
        if (e.key === 'Escape') chat.setOpen(false)
      }}
      className={`sheet-in sheet-in-side pointer-events-auto fixed inset-x-0 bottom-0 z-30 flex max-h-[70dvh] flex-col rounded-t-xl font-city md:inset-x-auto md:bottom-5 md:right-5 md:w-[25rem] md:rounded-xl ${PLATE}`}
    >
      <header className="flex items-center justify-between pl-5 pr-2 pt-2">
        <h2 className="text-[18px] font-semibold">The guide</h2>
        <Close onClick={() => chat.setOpen(false)} />
      </header>
      <div ref={log} className="min-h-32 flex-1 space-y-3 overflow-y-auto px-5 py-3" aria-live="polite">
        {chat.turns.map((t, i) => (
          <p key={i} className={t.role === 'model' ? 'max-w-[34ch] text-[16px] leading-relaxed' : 'ml-auto max-w-[30ch] rounded-lg bg-white/[0.08] px-3 py-2 text-[15.5px] leading-relaxed'}>
            {t.text}
          </p>
        ))}
        {chat.turns.length === 1 && (
          <div className="flex flex-col items-start gap-2 pt-1">
            {STARTERS.map((s) => (
              <Button key={s} onClick={() => chat.send(s)} className="text-left">
                {s}
              </Button>
            ))}
          </div>
        )}
        {chat.pending && <p className="text-[15px] text-[#98a1b0]">Thinking…</p>}
        {chat.error && <p className="text-[15px] leading-relaxed text-[#ff9d8f]">{chat.error}</p>}
      </div>
      <form
        className="flex gap-2 p-3"
        onSubmit={(e) => {
          e.preventDefault()
          chat.send(draft)
          setDraft('')
        }}
      >
        <input ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Your question" placeholder="Ask about the work" className="min-h-11 min-w-0 flex-1 rounded-md bg-white/[0.07] px-3.5 text-[16px] text-white ring-1 ring-white/12 placeholder:text-[#98a1b0] focus:outline-2 focus:outline-[#ffb35c]" />
        <button type="submit" disabled={chat.pending || !draft.trim()} className="min-h-11 rounded-md bg-[#ffb35c] px-4 text-[15px] font-semibold text-[#1a1206] disabled:bg-white/15 disabled:text-[#98a1b0]">
          Send
        </button>
      </form>
    </section>
  )
}
