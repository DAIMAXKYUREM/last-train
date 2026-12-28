'use client'

import { useCallback, useState } from 'react'
import { MAX_CHARS_PER_MESSAGE } from './agent'

export type Turn = { role: 'user' | 'model'; text: string }

export type AgentChat = ReturnType<typeof useAgentChat>

const OPENER: Turn = {
  role: 'model',
  text: "Long ride. I know the guy whose posters those are, if you're curious — ask me anything about his work.",
}

/**
 * Conversation state for the passenger opposite.
 *
 * History is sent whole on each turn rather than kept server-side: the route is
 * stateless, which is what lets it run as a serverless function without a store
 * behind it. The route trims the history to a fixed window, so this cannot grow
 * into an expensive request no matter how long someone talks.
 */
export function useAgentChat(opener: string = OPENER.text) {
  const [open, setOpenState] = useState(false)
  /**
   * Latches on the first open and never clears. The agent's VRM is ~11 MB and
   * most visitors will never talk to him, so it is not fetched until someone
   * actually does — and once fetched it stays, so closing the panel does not
   * throw the model away.
   */
  const [started, setStarted] = useState(false)

  const setOpen = useCallback((v: boolean) => {
    setOpenState(v)
    if (v) setStarted(true)
  }, [])

  const [turns, setTurns] = useState<Turn[]>(() => [{ role: 'model', text: opener }])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, MAX_CHARS_PER_MESSAGE)
      if (!text || pending) return

      const next: Turn[] = [...turns, { role: 'user', text }]
      setTurns(next)
      setPending(true)
      setError(null)

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // The opener is ours, not the model's — sending it back as history
          // would have it reintroducing itself.
          body: JSON.stringify({ messages: next.slice(1) }),
        })
        const data = await res.json()

        if (!res.ok) setError(data?.error ?? 'The line went quiet.')
        else setTurns((t) => [...t, { role: 'model', text: data.text }])
      } catch {
        setError('Could not reach him.')
      } finally {
        setPending(false)
      }
    },
    [pending, turns],
  )

  const reset = useCallback(() => {
    setTurns([{ role: 'model', text: opener }])
    setError(null)
  }, [opener])

  return { open, setOpen, started, turns, pending, error, send, reset }
}
