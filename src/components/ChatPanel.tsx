'use client'

import { useEffect, useRef, useState } from 'react'
import type { AgentChat } from '@/lib/useAgentChat'

/**
 * Talking to the passenger opposite.
 *
 * Styled as conversation rather than as a chat product — no avatars beside
 * every line, no timestamps, no bubbles with tails. Their words sit plain on
 * the left, yours indented and dimmer on the right, because the point is that
 * you are listening to someone rather than operating a widget.
 */
export function ChatPanel({ chat }: { chat: AgentChat }) {
  const [draft, setDraft] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)

  // Follow the conversation down as it grows.
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' })
  }, [chat.turns, chat.pending])

  useEffect(() => {
    if (!chat.open) return
    input.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') chat.setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [chat])

  if (!chat.open) return null

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    chat.send(draft)
    setDraft('')
  }

  return (
    <div className="pointer-events-auto fixed inset-x-4 bottom-24 z-40 flex max-h-[70vh] flex-col overflow-hidden rounded-xl border border-white/12 bg-[#0d121c]/94 backdrop-blur-xl md:inset-x-auto md:bottom-9 md:left-1/2 md:w-[34rem] md:-translate-x-1/2">
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5">
        <p className="font-mono text-[10px] tracking-[0.24em] text-white/45">
          同乗者 · THE PASSENGER OPPOSITE
        </p>
        <div className="flex items-center gap-3">
          <button
            onClick={chat.reset}
            className="font-mono text-[10px] tracking-[0.18em] text-white/35 transition hover:text-white"
          >
            RESTART
          </button>
          <button
            onClick={() => chat.setOpen(false)}
            aria-label="Close"
            className="font-mono text-[10px] tracking-[0.18em] text-white/40 transition hover:text-white"
          >
            ✕
          </button>
        </div>
      </div>

      <div ref={log} className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {chat.turns.map((t, i) =>
          t.role === 'model' ? (
            <p key={i} className="max-w-[42ch] text-[14.5px] leading-relaxed text-white/85">
              {t.text}
            </p>
          ) : (
            <p
              key={i}
              className="ml-auto max-w-[36ch] text-right text-[14px] leading-relaxed text-white/45"
            >
              {t.text}
            </p>
          ),
        )}

        {chat.pending && (
          <p className="font-mono text-[11px] tracking-[0.2em] text-white/30">thinking…</p>
        )}
        {chat.error && (
          <p className="font-mono text-[11px] leading-relaxed tracking-wide text-red-300/70">
            {chat.error}
          </p>
        )}
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-white/8 p-3">
        <input
          ref={input}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask about his work…"
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-[14px] text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
        />
        <button
          type="submit"
          disabled={chat.pending || !draft.trim()}
          className="shrink-0 rounded-lg bg-white/90 px-4 py-2.5 font-mono text-[11px] tracking-[0.16em] text-black transition hover:bg-white disabled:cursor-not-allowed disabled:bg-white/20 disabled:text-white/40"
        >
          SEND
        </button>
      </form>
    </div>
  )
}
